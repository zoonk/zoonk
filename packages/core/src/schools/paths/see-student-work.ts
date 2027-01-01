import "server-only";
import { type Assignment, and, eq, matching, sql, tables } from "@zoonk/db";
import { type AssignmentKind } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getSkillNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { pictureSkills } from "../library/skill-pictures";
import { readPlaceNow } from "../people/place-now";
import { hasLessons } from "../plans/school-plan";
import { listReadable, readSaid, saidAnswerSchema } from "../skills/read-said";
import { listRunningTries } from "../tests/list-running-tries";
import { mayReadResults } from "../tests/may-read-results";
import { countAsked } from "../tests/own-questions";
import { readTestRules } from "../tests/test-rules";
import { assignmentKindSchema } from "../work/assignment-kind";
import { listRunOut, whenDone } from "../work/done-work";
import { WORK_STATE_FIELDS, findWorkState, toSchoolDay } from "../work/given-rows";
import { nameLessons } from "../work/name-lessons";
import { findLatestTry, findReadTry } from "../work/work-decision";
import { givenStopSchema } from "./path-contract";
import { isPathShown, readPaths } from "./read-paths";
import { type StudentReach, readStudentReach } from "./read-student-reach";

/** The newest. What came before is in the class's own work. */
const MOST_DONE = 60;

const stopSchema = givenStopSchema
  .extend({ isDone: z.boolean(), isOpened: z.boolean() })
  .meta({ id: "PathStop" });

const studentPathSchema = z
  .object({
    classSubjectId: z.string(),
    /** What it's for. */
    goal: z.object({ id: z.string(), name: z.string() }),
    id: z.string(),
    isFinished: z.boolean(),
    /** Whoever reads it may take something out or add to it. */
    mayChange: z.boolean(),
    stops: z.array(stopSchema),
    /** What they said wrong that it was made from, the newest first. */
    why: z.array(saidAnswerSchema),
  })
  .meta({ id: "StudentPath" });
export type SeenPath = z.output<typeof studentPathSchema>;

const doneSchema = z
  .object({
    assignmentId: z.string(),
    /** When they ended it. */
    doneOn: z.iso.date(),
    kind: assignmentKindSchema,
    /** Whose title a lesson goes by. */
    lessonId: z.string().nullable(),
    /** How many of its questions they got right the first time. Null for what has no marks to show. */
    marks: z.object({ of: z.int(), right: z.int() }).nullable(),
    picture: lessonIconSchema,
    title: z.string(),
  })
  .meta({ id: "DoneWork" });
export type DoneWork = z.output<typeof doneSchema>;

const studentWorkSchema = z.object({
  /** The class they're in. Null for one who's in none. */
  classId: z.string().nullable(),
  /** What they did, the newest first. What they didn't do is never here. */
  done: z.array(doneSchema),
  /** One a subject at most: what's open, and what they finished lately. */
  paths: z.array(studentPathSchema),
  today: z.iso.date().nullable(),
});

const NOTHING = { classId: null, done: [], paths: [], today: null };

/** What's marked question by question. A text or a file is done, and how good it is is its teacher's to say. */
const WITH_MARKS = new Set<AssignmentKind>(["practice", "quickCheck", "test"]);

/** What was asked without its words, which are nearly all of a row. */
const QUESTIONS = {
  questions: (row: { content: unknown }) => sql<unknown>`jsonb_build_object(
    'questions', (
      SELECT jsonb_agg(jsonb_build_object('id', one->'id', 'skillId', one->'skillId'))
      FROM jsonb_path_query(${row.content}, '$.questions[*]') one
    ),
    'versions', ${row.content}->'versions'
  )`,
} as const;

const askedSchema = z.object({
  questions: z.array(z.object({ id: z.string(), skillId: z.string().nullable() })),
  versions: z.record(z.string(), z.array(z.unknown())),
});

/** How many questions this work asked its student. None for what has no questions, such as a text. */
function countQuestions({
  given: { kind, questions, rules },
  variant,
}: {
  given: Pick<Assignment, "kind" | "rules"> & { questions: unknown };
  variant: string | null;
}): number {
  const content = askedSchema.safeParse(questions).data;

  if (!content) {
    return 0;
  }

  return kind === "test"
    ? countAsked({ content, rules: readTestRules(rules), variant })
    : content.questions.length;
}

/** How many answers of a try were right the first time. */
const RIGHT_ANSWERS = {
  right: ({ id }: Pick<typeof tables.works, "id">) => {
    const { round, verdict, workId } = tables.workAnswers;
    const isRight = and(eq(workId, id), eq(round, 1), eq(verdict, "right"));
    return sql<number>`(SELECT count(*)::int FROM ${tables.workAnswers} WHERE ${isRight})`;
  },
} as const;

type Reading = {
  db: SchoolsDb;
  enrollmentId: string;
  now: Date;
  subjects: StudentReach["subjects"];
  teaches: boolean;
  timeZone: string;
};

/** The newest pieces they ended, by id. Nothing of one that's left out is read. */
async function listNewestDone({
  db,
  enrollmentId,
  now,
  subjects,
}: Pick<Reading, "db" | "enrollmentId" | "now" | "subjects">): Promise<string[]> {
  const runOut = await listRunOut({ db, now, where: { works: { enrollmentId } } });
  const { assignments } = tables;

  const isTheirs = matching.assignments({
    // Words of a language they went over by themselves, and how a child writes, are no work of theirs.
    NOT: {
      OR: [{ kind: "writing" }, { kind: "lesson", lessonId: { isNull: true } }],
      givenById: { isNull: true },
    },
    classSubjectId: { in: subjects.map(({ id }) => id) },
    works: { enrollmentId },
  });

  const { rows } = await db.execute<{ id: string }>(sql`
    SELECT id FROM (
      SELECT ${assignments.id}, ${whenDone({ assignment: assignments, enrollmentId, runOut })} AS at
      FROM ${assignments} WHERE ${isTheirs}
    ) done
    WHERE at IS NOT NULL ORDER BY at DESC, id DESC LIMIT ${MOST_DONE}`);

  return rows.map(({ id }) => id);
}

async function listDone({
  db,
  enrollmentId,
  now,
  subjects,
  teaches,
  timeZone,
}: Reading): Promise<DoneWork[]> {
  const ids = await listNewestDone({ db, enrollmentId, now, subjects });

  const given = await db.query.assignments.findMany({
    columns: { content: false },
    extras: QUESTIONS,
    where: { id: { in: ids } },
    with: {
      works: {
        ...WORK_STATE_FIELDS,
        columns: { ...WORK_STATE_FIELDS.columns, finishedAt: true, updatedAt: true, variant: true },
        extras: { ...WORK_STATE_FIELDS.extras, ...RIGHT_ANSWERS },
        where: { enrollmentId },
      },
    },
  });

  const byId = new Map(given.map((one) => [one.id, one]));
  const newest = ids.flatMap((id) => byId.get(id) ?? []);

  return newest.flatMap(({ questions, works: tries, ...asked }) => {
    const state = findWorkState({ asked, now, tries });
    const isTest = asked.kind === "test";
    const read = isTest ? findLatestTry(tries) : findReadTry(tries);

    if (!read) {
      return [];
    }

    const seesTests = subjects.some((one) => one.id === asked.classSubjectId && one.seesTests);

    const mayRead =
      !isTest || (seesTests && mayReadResults({ now, teaches, test: asked, timeZone }));

    const of = countQuestions({ given: { ...asked, questions }, variant: read.variant });
    const hasMarks = WITH_MARKS.has(asked.kind) && mayRead && state === "done" && of > 0;

    return [
      {
        assignmentId: asked.id,
        doneOn: toSchoolDay(read.finishedAt ?? read.updatedAt, timeZone),
        kind: asked.kind,
        lessonId: asked.lessonId,
        marks: hasMarks ? { of, right: read.right } : null,
        picture: null,
        title: asked.title ?? "",
      },
    ];
  });
}

/** What a student did, and the path they're on with how far along it they are. */
export const seeStudentWork = defineSchoolRead({
  area: "learning",
  complete: async ({ done, paths, ...seen }) => {
    const stops = paths.flatMap((path) => path.stops);
    const said = paths.flatMap(({ why }) => why);

    const skillIds = toIdKey([
      ...paths.map(({ goal }) => goal.id),
      ...stops.map(({ skillId }) => skillId),
    ]);

    const [names, pictures, namedDone, namedStops, namedSaid] = await Promise.all([
      getSkillNameRows(skillIds),
      pictureSkills(skillIds),
      nameLessons(done),
      nameLessons(stops),
      nameLessons(said.map((one) => ({ ...one, picture: null }))),
    ]);

    const nameOf = new Map(names.map(({ id, name }) => [id, name]));
    const stopOf = new Map(namedStops.map((stop) => [stop.assignmentId, stop]));
    const titleOf = new Map(namedSaid.map(({ id, title }) => [id, title]));

    return {
      ...seen,
      done: namedDone,
      paths: paths.map((path) => ({
        ...path,
        goal: { ...path.goal, name: nameOf.get(path.goal.id) ?? "" },
        stops: path.stops.map((stop) => {
          const named = stopOf.get(stop.assignmentId) ?? stop;
          return { ...named, picture: named.picture ?? pictures.get(stop.skillId ?? "") ?? null };
        }),
        why: path.why.map((one) => ({ ...one, title: titleOf.get(one.id) ?? one.title })),
      })),
    };
  },
  input: z.strictObject({ personId: uuidSchema() }),
  isOnPhone: true,
  name: "seeStudentWork",
  output: studentWorkSchema,
  run: async ({ actor, db, may, now, school, teaches }, { personId }) => {
    const place = await readPlaceNow(db, { now, personId, school });

    if (!place) {
      return NOTHING;
    }

    const { classId, id: enrollmentId, schoolClass } = place;
    const { timeZone } = school;

    const { subjects } = await readStudentReach({ actor, classId, db, may, now, personId, school });

    const paths = await readPaths({ classId, db, enrollmentIds: [enrollmentId] });

    // A subject's newest stands for it, and one that ended a while ago is only something they did.
    const shown = subjects.flatMap(({ id }) => {
      const newest = paths.find(({ classSubjectId }) => classSubjectId === id);
      return newest && isPathShown(newest, now) ? [newest] : [];
    });

    const running = await listRunningTries({
      db,
      now,
      school,
      teaches,
      where: { works: { personId } },
    });

    const readable = await listReadable({
      answerIds: shown.flatMap(({ answerIds }) => answerIds),
      db,
      running,
      subjects,
    });

    const said = await readSaid({ answerIds: readable, db, timeZone });
    const isOpen = schoolClass.year.state === "open" && hasLessons(school.plan);

    return {
      classId,
      done: await listDone({ db, enrollmentId, now, subjects, teaches, timeZone }),
      paths: shown.map(({ answerIds, classSubjectId, finishedAt, goalSkillId, id, stops }) => ({
        classSubjectId,
        goal: { id: goalSkillId, name: "" },
        id,
        isFinished: finishedAt !== null,
        mayChange:
          isOpen && subjects.some((subject) => subject.id === classSubjectId && subject.mayGive),
        stops: stops.map((stop) => ({ ...stop, picture: null, title: stop.title ?? "" })),
        why: said.filter((one) => answerIds.includes(one.id) && !one.isRight),
      })),
      today: toSchoolDay(now, timeZone),
    };
  },
  target: ({ personId }) => ({ person: personId }),
});
