import "server-only";
import { foundRow } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { getSchoolDay } from "../access/school-day";
import { AWAY_MEANINGS } from "../attendance/away";
import { inClassNow, listClassmates } from "../attendance/expected-students";
import { nameCourse, nameCourses } from "../classes/name-courses";
import { shownNameSchema } from "../day/see-class";
import { readTheirSubjects } from "../day/their-subjects";
import { readWorkColumns } from "../marks/work-columns";
import { localizedSchema } from "../places/place-schema";
import { orderSubjects } from "../places/subject-order";
import { yearRulesSchema } from "../places/year-schema";
import { countHands, tallyRoom } from "../room/tally-room";
import { TEST_WAYS, readTestRules } from "../tests/test-rules";
import { textToReadFirstSchema } from "../writing/text-to-read-first";
import { assignmentKindSchema } from "./assignment-kind";
import { readSubjectGrades } from "./class-course";
import {
  WORK_STATES,
  WORK_STATE_FIELDS,
  findWorkState,
  listQuestionTexts,
  toSchoolDay,
} from "./given-rows";
import { readHandInTask } from "./hand-in-task";
import { nameLessons } from "./name-lessons";
import { findLatestTry } from "./work-decision";

/** Newest first, more than a class gets in a month. */
const MOST_WORK = 60;
const MOST_STUCK = 3;
const FEWEST_STUCK = 2;

const givenSchema = z.object({
  classSubjectId: z.string(),
  dueOn: z.iso.date().nullable(),
  givenOn: z.iso.date(),
  id: z.string(),
  kind: assignmentKindSchema,
  /** Whose title a lesson goes by. */
  lessonId: z.string().nullable(),
  subjectKey: z.string(),
  title: z.string(),
});

const classWorkSchema = z.object({
  className: z.string(),
  languages: z.array(z.string()),
  mayGive: z.boolean(),
  subjects: z.array(
    z.object({
      /** There are lessons in it to go ahead to. */
      hasCourse: z.boolean(),
      id: z.string(),
      key: z.string(),
      mayGoAhead: z.boolean(),
      name: localizedSchema,
    }),
  ),
  today: z.iso.date(),
  work: z.array(
    givenSchema.extend({
      done: z.int(),
      of: z.int(),
      /** Students with something only a teacher can read. */
      toCheck: z.int(),
      /** How a class takes a test: on paper, on screens or holding up cards. Null for any other work. */
      way: z.enum(TEST_WAYS).nullable(),
    }),
  ),
});

/** What a class was given, newest first, with how many did it. Never who's behind. */
export const seeClassWork = defineSchoolRead({
  area: "work",
  complete: async (seen) => {
    const [subjects, work] = await Promise.all([
      nameCourses(seen.subjects),
      nameLessons(seen.work),
    ]);

    return { ...seen, subjects, work };
  },
  input: z.strictObject({ classId: uuidSchema() }),
  isOnPhone: true,
  name: "seeClassWork",
  output: classWorkSchema,
  run: async ({ actor, db, may, now, school }, { classId }) => {
    const { name, subjects, year } = await db.query.schoolClasses
      .findFirst({
        where: { id: classId },
        with: { subjects: { orderBy: { id: "asc" } }, year: true },
      })
      .then(foundRow);

    const rules = yearRulesSchema.parse(year.rules);

    const isTheirs = await readTheirSubjects({
      area: "work",
      classId,
      db,
      now,
      personId: actor.personId,
      school,
    });

    const own = orderSubjects(subjects, rules).filter(({ id }) => isTheirs(id));

    const students = await listClassmates({
      db,
      school,
      where: inClassNow({ classId, now, timeZone: school.timeZone, year }),
    });

    const inClass = new Set(students.map(({ enrollmentId }) => enrollmentId));

    const rows = await db.query.assignments.findMany({
      columns: { content: false },
      limit: MOST_WORK,
      orderBy: { createdAt: "desc" },
      where: {
        // The class's next lesson was given by nobody, and shows once a student wrote something in it.
        OR: [{ givenById: { isNotNull: true } }, { works: { answers: { verdict: "waiting" } } }],
        classSubjectId: { in: own.map(({ id }) => id) },
      },
      with: { works: WORK_STATE_FIELDS },
    });

    return {
      className: name,
      languages: rules.languages,
      mayGive: may("change", "work") && year.state === "open",
      subjects: own.map(({ grades, id, mayGoAhead, subjectKey }) => ({
        hasCourse: [...readSubjectGrades(grades).values()].some((course) => course !== null),
        id,
        key: subjectKey,
        mayGoAhead,
        name: rules.subjects.find(({ key }) => key === subjectKey)?.name ?? { en: subjectKey },
      })),
      today: toSchoolDay(now, school.timeZone),
      work: rows.map((row) => {
        const receivers = row.enrollmentIds.length > 0 ? row.enrollmentIds : [...inClass];
        const present = receivers.filter((id) => inClass.has(id));

        const states = present.map((id) =>
          findWorkState({
            asked: row,
            now,
            tries: row.works.filter(({ enrollmentId }) => enrollmentId === id),
          }),
        );

        return {
          classSubjectId: row.classSubjectId,
          done: Math.max(
            states.filter((state) => state === "done" || state === "toCheck").length,
            countHands(row),
          ),
          dueOn: row.dueAt && toSchoolDay(row.dueAt, school.timeZone),
          givenOn: toSchoolDay(row.createdAt, school.timeZone),
          id: row.id,
          kind: row.kind,
          lessonId: row.lessonId,
          of: present.length,
          subjectKey: own.find(({ id }) => id === row.classSubjectId)?.subjectKey ?? "",
          title: row.title ?? "",
          toCheck: states.filter((state) => state === "toCheck").length,
          way: row.kind === "test" ? readTestRules(row.rules).way : null,
        };
      }),
    };
  },
  target: ({ classId }) => ({ class: classId }),
});

const oneSchema = givenSchema.extend({
  /** What a whole room answered to each question at once, by cards or by hands. */
  asked: z.array(z.object({ id: z.string(), of: z.int(), right: z.int(), text: z.string() })),
  /** Nobody opened it yet and it has no grade, so giving it can be undone. */
  canTakeBack: z.boolean(),
  classId: z.string(),
  className: z.string(),
  languages: z.array(z.string()),
  mayCheck: z.boolean(),
  /** What a student can be handed in for. */
  mayHandInFor: z.boolean(),
  prompt: z.string().nullable(),
  /** The questions most missed at first, each with who. */
  stuck: z.array(z.object({ id: z.string(), personIds: z.array(z.string()), text: z.string() })),
  students: z.array(
    z.object({
      enrollmentId: z.string(),
      name: shownNameSchema,
      personId: z.string(),
      right: z.int(),
      state: z.enum(WORK_STATES),
      /** They weren't here the day it was given, and haven't done it. */
      wasAway: z.boolean(),
      /** Their latest try. */
      workId: z.string().nullable(),
      wrong: z.int(),
    }),
  ),
  subjectName: localizedSchema,
  /** What a class reads before it writes. */
  texts: z.array(textToReadFirstSchema),
  today: z.iso.date(),
});

/** One thing that was given: who did it, where they got stuck and what waits to be read. */
export const seeAssignment = defineSchoolRead({
  area: "work",
  complete: async (seen) => {
    const [named, [lesson]] = await Promise.all([nameCourse(seen), nameLessons([seen])]);
    return { ...named, title: lesson?.title ?? "" };
  },
  input: z.strictObject({ assignmentId: uuidSchema() }),
  name: "seeAssignment",
  output: oneSchema,
  run: async ({ db, may, now, school }, { assignmentId }) => {
    const { classSubject, works, ...row } = await db.query.assignments
      .findFirst({
        where: { id: assignmentId },
        with: {
          classSubject: { with: { schoolClass: { with: { year: true } } } },
          works: {
            ...WORK_STATE_FIELDS,
            columns: { ...WORK_STATE_FIELDS.columns, id: true, personId: true },
            with: {
              answers: { columns: { questionKey: true, verdict: true }, where: { round: 1 } },
            },
          },
        },
      })
      .then(foundRow);

    const { schoolClass, subjectKey } = classSubject;
    const { year } = schoolClass;
    const rules = yearRulesSchema.parse(year.rules);
    const givenDay = getSchoolDay({ now: row.createdAt, timeZone: school.timeZone });

    const inClass = await listClassmates({
      db,
      school,
      where: inClassNow({ classId: row.classId, now, timeZone: school.timeZone, year }),
    });

    const receivers = new Set(row.enrollmentIds);

    const roll = { day: { eq: givenDay } };

    const away = await db.query.attendanceMarks.findMany({
      columns: { enrollmentId: true },
      where: { classId: row.classId, meaning: { in: [...AWAY_MEANINGS] }, roll },
    });

    const task = await readHandInTask(db, assignmentId);
    const texts = listQuestionTexts(row);

    const missed = Map.groupBy(
      works.flatMap(({ answers, personId, try: nth }) =>
        nth === 1
          ? answers.flatMap(({ questionKey, verdict }) =>
              verdict === "wrong" ? [{ personId, questionKey }] : [],
            )
          : [],
      ),
      ({ questionKey }) => questionKey,
    );

    const isYearOpen = year.state === "open";
    const mayCheck = may("change", "work") && isYearOpen;

    const { isGraded, titles } = await readWorkColumns(db, assignmentId);
    const mayFree = !isGraded && (titles.length === 0 || may("change", "marks"));
    const isRoom = row.kind === "quickCheck";
    const hasAnswered = new Set(works.map(({ enrollmentId }) => enrollmentId));

    return {
      asked: isRoom
        ? tallyRoom({ answers: works.flatMap(({ answers }) => answers), room: row })
        : [],
      canTakeBack: mayCheck && row.givenById !== null && works.length === 0 && mayFree,
      classId: row.classId,
      className: schoolClass.name,
      classSubjectId: row.classSubjectId,
      dueOn: row.dueAt && toSchoolDay(row.dueAt, school.timeZone),
      givenOn: toSchoolDay(row.createdAt, school.timeZone),
      id: row.id,
      kind: row.kind,
      languages: rules.languages,
      lessonId: row.lessonId,
      mayCheck,
      mayHandInFor: mayCheck && task !== null,
      prompt: task?.prompt ?? null,
      stuck: [...missed]
        .filter(([key, who]) => who.length >= FEWEST_STUCK && texts.has(key))
        .toSorted(([, a], [, b]) => b.length - a.length)
        .slice(0, MOST_STUCK)
        .map(([key, who]) => ({
          id: key,
          personIds: who.map(({ personId }) => personId),
          text: texts.get(key) ?? "",
        })),
      students: inClass
        // Whoever showed no card owes nothing, so only who answered is here.
        .filter(({ enrollmentId }) =>
          isRoom
            ? hasAnswered.has(enrollmentId)
            : receivers.size === 0 || receivers.has(enrollmentId),
        )
        .map(({ enrollmentId, name, personId }) => {
          const tries = works.filter((work) => work.enrollmentId === enrollmentId);
          const latest = findLatestTry(tries);
          const state = findWorkState({ asked: row, now, tries });

          const count = (verdict: string) =>
            latest?.answers.filter((answer) => answer.verdict === verdict).length ?? 0;

          return {
            enrollmentId,
            name,
            personId,
            right: count("right"),
            state,
            wasAway:
              (state === "notYet" || state === "started") &&
              away.some((mark) => mark.enrollmentId === enrollmentId),
            workId: latest?.id ?? null,
            wrong: count("wrong"),
          };
        }),
      subjectKey,
      subjectName: rules.subjects.find(({ key }) => key === subjectKey)?.name ?? { en: subjectKey },
      texts: task?.texts ?? [],
      title: row.title ?? "",
      today: toSchoolDay(now, school.timeZone),
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
