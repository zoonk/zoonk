import { asc, db, desc } from "@zoonk/db";
import { addDays } from "@zoonk/utils/calendar-day";
import "server-only";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type LessonIcon, lessonIconSchema } from "../../library/icons/lesson-icon-contract";
import { readAsked } from "../../practice/asked-to-show";
import { isBack, listComingBack } from "../../practice/coming-back";
import { PRACTICE_MINUTES } from "../../practice/practice-minutes";
import { defineOwnRead } from "../access/define-teams-capability";
import { type OwnDb } from "../access/own-db";
import { readReturns, readTimeZone } from "../lessons/_utils/read-returns";
import {
  type Given,
  type OutlinedCourse,
  countMinutes,
  listLeft,
  outlineCourses,
} from "../lessons/given";
import { readNeeds } from "../lessons/read-needs";
import { myMonthTodaySchema, readMyMonthToday } from "../path/my-month";
import { readLastDayBefore } from "../people/_utils/read-hand-over";
import { shownPersonSchema } from "../people/person-look-contract";
import { readPictures } from "../pictures/read-pictures";
import {
  type PracticePerson,
  practicePersonSchema,
  readPracticePerson,
} from "../pictures/read-practice-person";
import { isExcusedOn } from "../required/read-excuse";
import { WORK_NEEDS, type WorkNeed } from "../work/work-facts";
import { byDayThenLength, getTheirDay } from "./_utils/their-day";

const GIVEN_KINDS = ["language", "meeting", "news", "situation", "task", "training"] as const;

const itemSchema = z.object({
  atTime: z.string().nullable(),
  /** Of a course with several, the one they're in, which `lessons` and `minutes` are about. */
  chapter: z.string().nullable(),
  dueOn: z.date().nullable(),
  givenBy: shownPersonSchema.nullable(),
  id: uuidSchema(),
  /** Then it has no day: nobody waits for it. */
  isExcused: z.boolean(),
  isRequired: z.boolean(),
  isStarted: z.boolean(),
  kind: z.enum(GIVEN_KINDS),
  language: z.string().nullable(),
  lessons: z.object({ done: z.int(), total: z.int() }).nullable(),
  /** Of what `lessons` has left, with the conversation it opens or ends with while that's left too. */
  minutes: z.int().nullable(),
  nextLessonId: uuidSchema().nullable(),
  picture: lessonIconSchema.nullable(),
  situationId: uuidSchema().nullable(),
  title: z.string().nullable(),
  trainingId: uuidSchema().nullable(),
  waitsFor: z.enum(WORK_NEEDS).nullable(),
  waitsForPerson: z.string().nullable(),
  /** Whom they practice with, for a conversation of its own. */
  who: practicePersonSchema.nullable(),
  words: z.string().nullable(),
});

export type TodayItem = z.output<typeof itemSchema>;

const OPENED: ReadonlySet<string> = new Set(["learn", "practice"]);

const NO_COURSE = {
  chapter: null,
  isRequired: false,
  lessons: null,
  minutes: null,
  nextLessonId: null,
  waitsFor: null,
} satisfies Partial<TodayItem>;

function toLength(
  kind: TodayItem["kind"],
  { course, needs }: { course?: OutlinedCourse; needs: readonly WorkNeed[] },
) {
  if (!course) {
    return {
      ...NO_COURSE,
      minutes: kind === "situation" ? PRACTICE_MINUTES : null,
      waitsFor: needs[0] ?? null,
    };
  }

  const [next] = listLeft(course);

  const chapter =
    course.chapters.length > 1 ? course.chapters.find(({ id }) => id === next?.chapterId) : null;

  const lessons = chapter
    ? course.lessons.filter(({ chapterId }) => chapterId === chapter.id)
    : course.lessons;

  const left = listLeft({ lessons });

  return {
    chapter: chapter?.title ?? null,
    isRequired: course.training.cardId !== null,
    lessons: { done: lessons.length - left.length, total: lessons.length },
    minutes: countMinutes(left) + (needs.includes("practice") ? PRACTICE_MINUTES : 0),
    nextLessonId: next?.id ?? null,
    waitsFor: needs[0] ?? null,
  };
}

async function readCourses(
  database: OwnDb,
  { organizationId, given }: { given: readonly Given[]; organizationId: string },
): Promise<Map<string, OutlinedCourse>> {
  const courses = await outlineCourses({ client: db, db: database, organizationId }, given);

  return new Map(
    courses.flatMap((course) => (course?.work ? [[course.work.id, course] as const] : [])),
  );
}

async function readOpenWork(
  database: OwnDb,
  { now, organizationId, today }: { now: Date; organizationId: string; today: Date },
): Promise<TodayItem[]> {
  const works = await database.query.teamsWorks.findMany({ where: { doneOn: { isNull: true } } });

  const idsOf = (key: "situationId" | "trainingId") => works.flatMap((work) => work[key] ?? []);

  const [assignments, trainings, situations, needs] = await Promise.all([
    database.query.teamsAssignments.findMany({
      where: { id: { in: works.map(({ assignmentId }) => assignmentId) } },
    }),
    database.query.teamsTrainings.findMany({ where: { id: { in: idsOf("trainingId") } } }),
    database.query.teamsSituations.findMany({ where: { id: { in: idsOf("situationId") } } }),
    readNeeds({ now, organizationId, works: works.filter(({ kind }) => kind === "training") }),
  ]);

  const given = works.flatMap((work) => {
    const training = work.kind === "training" && trainings.find(({ id }) => id === work.trainingId);
    return training ? [{ training, work }] : [];
  });

  const givers = assignments.flatMap(({ givenById }) => givenById ?? []);

  const [names, courses, pictureOf, lookOf] = await Promise.all([
    database.names.findMany({
      where: {
        id: {
          in: assignments.flatMap(({ checkerId, givenById }) =>
            [checkerId, givenById].flatMap((id) => id ?? []),
          ),
        },
      },
    }),
    readCourses(database, { given, organizationId }),
    readPictures([...trainings, ...situations]),
    database.findLooks(givers),
  ]);

  const nameOf = (id?: string | null) => names.find((person) => person.id === id)?.name ?? null;

  const findGiver = (id?: string | null) => {
    const name = nameOf(id);
    return id && name ? { id, look: lookOf(id), name } : null;
  };

  const toItem = (work: (typeof works)[number]): TodayItem => {
    const { assignmentId, id, kind, situationId, startedOn, trainingId } = work;
    const assignment = assignments.find((item) => item.id === assignmentId);
    const training = trainings.find((item) => item.id === trainingId);
    const situation = situations.find((item) => item.id === situationId);
    const isExcused = isExcusedOn(today, work);

    return {
      ...toLength(kind, { course: courses.get(id), needs: needs.get(id) ?? [] }),
      atTime: assignment?.atTime ?? null,
      dueOn: getTheirDay(work, { needs: needs.get(id), today }),
      givenBy: findGiver(assignment?.givenById),
      id,
      isExcused,
      isStarted: startedOn !== null,
      kind,
      language: assignment?.language ?? null,
      picture: pictureOf(training, situation),
      situationId: situationId ?? training?.situationId ?? null,
      title: courses.get(id)?.title ?? training?.title ?? situation?.title ?? null,
      trainingId,
      waitsForPerson: nameOf(assignment?.checkerId),
      who: situation ? readPracticePerson(situation) : null,
      words: assignment?.words ?? null,
    };
  };

  return works
    .filter(
      ({ id, kind }) =>
        kind !== "training" || courses.has(id) || needs.get(id)?.[0] === "signature",
    )
    .map((work) => toItem(work))
    .toSorted(byDayThenLength);
}

const answerSchema = z.object({
  /** Their own words, which the answer is to. Null for a practice they showed, which its page has. */
  asked: z.string().nullable(),
  from: shownPersonSchema.nullable(),
  id: uuidSchema(),
  kind: z.enum(["note", "practice"]),
  words: z.string(),
});

async function readAnswersWaiting(database: OwnDb): Promise<z.output<typeof answerSchema>[]> {
  const [notes, shown] = await Promise.all([
    database.query.teamsNotes.findMany({
      orderBy: (row) => [asc(row.answeredAt), asc(row.id)],
      where: { answerSeenAt: { isNull: true }, answeredAt: { isNotNull: true } },
    }),
    database.query.teamsShownPractices.findMany({
      orderBy: (row) => [asc(row.answeredAt), asc(row.id)],
      where: { answerSeenAt: { isNull: true }, answeredAt: { isNotNull: true } },
    }),
  ]);

  const ids = [...notes, ...shown].flatMap(({ toId }) => toId ?? []);

  const [names, lookOf] = await Promise.all([
    database.names.findMany({ where: { id: { in: ids } } }),
    database.findLooks(ids),
  ]);

  const toAnswer = ({
    answer,
    id,
    toId,
  }: {
    answer: string | null;
    id: string;
    toId: string | null;
  }) => {
    const person = names.find((one) => one.id === toId);

    return {
      from: person ? { id: person.id, look: lookOf(person.id), name: person.name } : null,
      id,
      words: answer ?? "",
    };
  };

  return [
    ...notes.map((note) => ({ ...toAnswer(note), asked: note.words, kind: "note" as const })),
    ...shown.map((practice) => ({ ...toAnswer(practice), asked: null, kind: "practice" as const })),
  ];
}

/** Something they still have open is already on the page, so it doesn't come twice. */
async function readComingBack(
  database: OwnDb,
  { open, timeZone, today }: { open: readonly TodayItem[]; timeZone: string; today: Date },
): Promise<{ picture: LessonIcon | null; situationId: string; title: string }[]> {
  const [company, runs] = await Promise.all([
    database.query.teamsCompanies.findFirst(),
    database.query.practiceRuns.findMany({ where: { situationId: { isNotNull: true } } }),
  ]);

  const isOpen = new Set(open.map(({ situationId }) => situationId));

  // Nobody new writes where a practice can't start: the company closed, or turned chats off.
  const back =
    company?.chatsOn && !company.closedAt
      ? listComingBack(runs, timeZone).filter((one) => isBack(one, today))
      : [];

  const ids = back.map(({ situationId }) => situationId).filter((id) => !isOpen.has(id));

  const situations = await database.query.teamsSituations.findMany({
    orderBy: (row) => [asc(row.title), asc(row.id)],
    where: { id: { in: [...ids] }, state: "ready" },
  });

  const pictureOf = await readPictures(situations);

  return situations.map((situation) => ({
    picture: pictureOf(situation),
    situationId: situation.id,
    title: situation.title,
  }));
}

const FINISHED = 4;

const finishedSchema = z.object({
  id: uuidSchema(),
  kind: z.enum(["situation", "training"]),
  picture: lessonIconSchema.nullable(),
  title: z.string(),
  who: practicePersonSchema.nullable(),
});

/** What they finished last, each once however often they took it. */
async function readFinished(
  database: OwnDb,
  open: readonly TodayItem[],
): Promise<z.output<typeof finishedSchema>[]> {
  const works = await database.query.teamsWorks.findMany({
    orderBy: (row) => [desc(row.doneOn), desc(row.id)],
    where: { doneOn: { isNotNull: true }, kind: { in: ["situation", "training"] } },
  });

  const isOpen = new Set(open.flatMap(({ situationId, trainingId }) => [situationId, trainingId]));

  const about = [...new Set(works.map((work) => work.trainingId ?? work.situationId))]
    .filter((id) => id !== null && !isOpen.has(id))
    .slice(0, FINISHED);

  const last = about.flatMap(
    (id) => works.find(({ situationId, trainingId }) => (trainingId ?? situationId) === id) ?? [],
  );

  const [trainings, situations] = await Promise.all([
    database.query.teamsTrainings.findMany({
      where: { id: { in: last.flatMap(({ trainingId }) => trainingId ?? []) } },
    }),
    database.query.teamsSituations.findMany({
      where: { id: { in: last.flatMap(({ situationId }) => situationId ?? []) } },
    }),
  ]);

  const pictureOf = await readPictures([...trainings, ...situations]);

  return last.flatMap(({ id, situationId, trainingId }) => {
    const training = trainings.find((one) => one.id === trainingId);
    const situation = situations.find((one) => one.id === situationId);
    const title = training?.title ?? situation?.title;

    return title
      ? [
          {
            id,
            kind: training ? ("training" as const) : ("situation" as const),
            picture: pictureOf(training, situation),
            title,
            who: situation ? readPracticePerson(situation) : null,
          },
        ]
      : [];
  });
}

async function findPracticePeople(
  database: OwnDb,
  situationIds: readonly string[],
): Promise<ReadonlyMap<string, PracticePerson | null>> {
  const situations = await database.query.teamsSituations.findMany({
    where: { id: { in: [...situationIds] } },
  });

  return new Map(situations.map((one) => [one.id, readPracticePerson(one)]));
}

/** Only what the company gave, and what's theirs from it. */
export const seeToday = defineOwnRead({
  input: z.strictObject({}),
  name: "seeToday",
  output: z.object({
    answers: z.array(answerSchema),
    comingBack: z.array(
      z.object({
        picture: lessonIconSchema.nullable(),
        situationId: uuidSchema(),
        title: z.string(),
        who: practicePersonSchema.nullable(),
      }),
    ),
    finished: z.array(finishedSchema),
    leavesOn: z.date().nullable(),
    month: myMonthTodaySchema.extend({ open: z.array(itemSchema) }).nullable(),
    nowOwns: z
      .object({
        wasLeavingOn: z.date().nullable().describe("A last day they had, which owning it took off"),
      })
      .nullable()
      .describe("The last owner left, and they own the company since this week"),
    open: z.array(itemSchema),
    returns: z.int(),
    returnsLater: z.boolean(),
    toShow: z.array(
      z.object({
        runId: uuidSchema().nullable(),
        runs: z.int(),
        situationId: uuidSchema(),
        title: z.string(),
        to: z.string(),
        who: practicePersonSchema.nullable(),
        workId: uuidSchema(),
      }),
    ),
    today: z.date(),
  }),
  run: async ({ actor, db: database, now }) => {
    const timeZone = await readTimeZone(database);
    const today = getDateInTimeZone({ date: now, timeZone });

    const [answers, asked, everything, returns, person, { month, notListed }, news] =
      await Promise.all([
        readAnswersWaiting(database),
        readAsked(database, now),
        readOpenWork(database, { ...actor, now, today }),
        readReturns(database, { now, timeZone }),
        database.query.teamsPeople.findFirst(),
        readMyMonthToday(db, { ...actor, today }),
        database.query.teamsMessages.findFirst({
          where: { day: { gt: addDays(today, -DAYS_PER_WEEK) }, kind: "nowOwns" },
        }),
      ]);

    const open = everything.filter(({ id }) => !notListed.has(id));

    const [comingBack, finished] = await Promise.all([
      readComingBack(database, { open: everything, timeZone, today }),
      readFinished(database, everything),
    ]);

    const people = await findPracticePeople(
      database,
      [...asked, ...comingBack].map(({ situationId }) => situationId),
    );

    const whoOf = (situationId: string) => people.get(situationId) ?? null;

    return {
      answers,
      comingBack: comingBack.map((one) => ({ ...one, who: whoOf(one.situationId) })),
      finished,
      leavesOn: person?.leavesOn ?? null,
      month: month && {
        ...month,
        open: everything.filter(({ id }) =>
          month.items.some(({ kind, workId }) => workId === id && OPENED.has(kind)),
        ),
      },
      nowOwns:
        news && person?.role === "owns"
          ? { wasLeavingOn: await readLastDayBefore(db, actor) }
          : null,
      open,
      returns: returns.due.length,
      returnsLater: returns.laterToo,
      toShow: asked.map(({ runs, situationId, title, to, workId }) => ({
        runId: runs.length === 1 ? (runs[0]?.runId ?? null) : null,
        runs: runs.length,
        situationId,
        title,
        to,
        who: whoOf(situationId),
        workId,
      })),
      today,
    };
  },
});
