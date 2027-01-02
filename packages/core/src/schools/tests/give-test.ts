import "server-only";
import { eq, foundRow, sql, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { toInstant } from "../day/school-time";
import { oweTallies } from "../results/owe-tallies";
import { assignmentContentSchemas } from "../work/assignment-content";
import { toSchoolDay } from "../work/given-rows";
import { readClassToGive } from "../work/given-to";
import { makeVersion } from "../work/make-version";
import { toJson } from "../work/to-json";
import { isForCards } from "./for-cards";
import { type TestContent, holdDraftTest, holdTest } from "./hold-test";
import { keepsResults } from "./keeps-results";
import { pickShort } from "./pick-test";
import { findLatestClosing, toClosing } from "./test-days";
import {
  SHORT_VERSION,
  type TestRules,
  dealSheets,
  picksItself,
  sayWhichTest,
  timeSchema,
} from "./test-rules";
import { listWhoTakes } from "./who-takes";

const LETTERS = ["A", "B", "C", "D"] as const;
const DAY_STARTS = "00:00";

const whenSchema = z
  .strictObject({
    day: z.iso.date(),
    /** On its last day. */
    ends: timeSchema.nullable(),
    /** Only on screens: the last day of one that stays open after its first. */
    lastDay: z.iso.date().optional(),
    /** On its first day. */
    starts: timeSchema.nullable(),
  })
  .refine(
    ({ day, ends, lastDay = day, starts }) =>
      lastDay > day || (lastDay === day && (!ends || !starts || starts < ends)),
    "It ends after it starts",
  );

/** Every version this test needs, saved with its questions: a printed sheet reads the same letters for good. */
function makeVersions({
  assignmentId,
  questions,
  rules: { fit, versions },
}: {
  assignmentId: string;
  questions: TestContent["questions"];
  rules: TestRules;
}): TestContent["versions"] {
  const letters: string[] = LETTERS.slice(0, versions);
  const hasShort = Object.values(fit).some(({ isShort }) => isShort);

  return Object.fromEntries<TestContent["versions"][string]>(
    [...letters, ...(hasShort ? [SHORT_VERSION] : [])].map((letter) => [
      letter,
      makeVersion({
        assignmentId,
        letter,
        questions: letter === SHORT_VERSION ? pickShort(questions) : questions,
      }),
    ]),
  );
}

/** A class's copy of a test many classes take has a day of its own, inside the days its office set. */
function isOutOfRound(
  { window }: Pick<TestRules, "window">,
  when: { day: string; lastDay?: string } | null,
): boolean {
  return (
    window !== null &&
    (!when || when.day < window.firstDay || (when.lastDay ?? when.day) > window.lastDay)
  );
}

/** When it opens and closes. One with no hours has its whole day, and one for any day has neither. */
function toOpening(when: z.output<typeof whenSchema> | null, timeZone: string) {
  return {
    dueAt: when && toClosing({ day: when.lastDay ?? when.day, ends: when.ends, timeZone }),
    opensAt: when && toInstant({ day: when.day, time: when.starts ?? DAY_STARTS, timeZone }),
  };
}

/**
 * Gives a test to its class. From here on its questions, its versions and whose sheet is whose never change,
 * so what's printed today reads the same next month.
 */
export const giveTest = defineSchoolChange({
  alsoChanges: ["learning"],
  area: "work",
  input: z.strictObject({
    assignmentId: uuidSchema(),
    /** Null for any day, such as paper a teacher hands out when it suits them. Paper and cards have no hours. */
    when: whenSchema.nullable(),
  }),
  name: "giveTest",
  output: z.object({}),
  run: async ({ actor, db, now, school, target }, { assignmentId, when }) => {
    const test = await holdDraftTest({ db, school }, assignmentId);
    const { content, row, rules } = test;
    const { today } = await readClassToGive({ classId: target.classId ?? "", db, now, school });

    if (when && when.day < today) {
      return refuse("dayPassed");
    }

    if (isOutOfRound(rules, when)) {
      return refuse("outOfRound");
    }

    const { questions } = content;

    if (questions.length === 0) {
      return refuse("noQuestions");
    }

    if (rules.way === "cards" && !isForCards(questions)) {
      return refuse("notForCards");
    }

    const isOverDays = Boolean(when?.lastDay && when.lastDay > when.day);

    if (isOverDays && rules.way !== "screens") {
      return refuse("onlyOnScreens");
    }

    const students = await listWhoTakes({ db, now, school, test });
    const enrollmentIds = students.map(({ enrollmentId }) => enrollmentId);

    if (enrollmentIds.length === 0) {
      return refuse("nobody");
    }

    const inClass = new Set(enrollmentIds);
    const mayBeShort = !picksItself(rules);

    const fit = Object.fromEntries(
      Object.entries(rules.fit)
        .filter(([id]) => inClass.has(id))
        .map(([id, { isLarge, isShort }]) => [id, { isLarge, isShort: isShort && mayBeShort }]),
    );

    const versions = makeVersions({ assignmentId, questions, rules: { ...rules, fit } });

    const sheets = dealSheets({
      enrollmentIds,
      fit,
      isForAll: row.enrollmentIds.length === 0,
      versions: Object.keys(versions),
    });

    foundRow(
      await db
        .update(tables.assignments)
        .set({
          content: toJson(assignmentContentSchemas.test.parse({ questions, versions })),
          ...toOpening(when, school.timeZone),
          // One for any day is of the day it was given, however long ago somebody began it.
          createdAt: now,
          givenById: actor.personId,
          rules: toJson({ ...rules, fit, isOverDays, sheets } satisfies TestRules),
        })
        .where(eq(tables.assignments.id, assignmentId))
        .returning({ id: tables.assignments.id }),
    );

    return {
      after: {
        day: when?.day ?? null,
        ...(isOverDays && { lastDay: when?.lastDay }),
        questions: questions.length,
        ...sayWhichTest(row),
      },
      before: null,
      output: {},
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});

/**
 * Another day for a test on paper or cards, or any day. Nothing opens or closes by it: it's what students and
 * families are told, so it has to follow what really happens.
 */
export const changeTestDay = defineSchoolChange({
  alsoChanges: ["learning", "marks"],
  area: "work",
  input: z.strictObject({ assignmentId: uuidSchema(), day: z.iso.date().nullable() }),
  name: "changeTestDay",
  output: z.object({}),
  run: async ({ db, now, school, target }, { assignmentId, day }) => {
    const { isGiven, row, rules } = await holdTest(db, assignmentId);
    const { timeZone } = school;
    const { today } = await readClassToGive({ classId: target.classId ?? "", db, now, school });

    if (!isGiven || rules.way === "screens") {
      return refuse("notThere");
    }

    if (day && day < today) {
      return refuse("dayPassed");
    }

    if (isOutOfRound(rules, day ? { day } : null)) {
      return refuse("outOfRound");
    }

    foundRow(
      await db
        .update(tables.assignments)
        .set(toOpening(day ? { day, ends: null, starts: null } : null, timeZone))
        .where(eq(tables.assignments.id, assignmentId))
        .returning({ id: tables.assignments.id }),
    );

    return {
      after: { day, ...sayWhichTest(row) },
      before: { day: row.opensAt && toSchoolDay(row.opensAt, timeZone) },
      output: {},
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});

/** Lets a class, or one student, go on for longer: a fire drill, a line that dropped, an arm in a cast. */
export const giveMoreTime = defineSchoolChange({
  alsoChanges: ["learning", "marks"],
  area: "work",
  input: z.strictObject({
    assignmentId: uuidSchema(),
    /** Null for everyone. */
    enrollmentId: uuidSchema().nullable(),
    minutes: z.int().min(1).max(60),
  }),
  name: "giveMoreTime",
  output: z.object({ works: z.int() }),
  run: async ({ db, now, school }, { assignmentId, enrollmentId, minutes }) => {
    const { row, rules } = await holdTest(db, assignmentId);
    const latest = findLatestClosing({ rules, timeZone: school.timeZone });

    // Once its answers are out, nobody goes on.
    if (row.resultsAt) {
      return refuse("sharedAlready");
    }

    if (latest && latest <= now) {
      return refuse("outOfRound");
    }

    // Over several days, everyone is whoever is taking it today: Monday's have been home with it since.
    const since = keepsResults(row, now)
      ? toInstant({
          day: toSchoolDay(now, school.timeZone),
          time: DAY_STARTS,
          timeZone: school.timeZone,
        })
      : new Date(0);

    // Only their latest try, and from now for someone whose time already ran out. Whoever handed it in is done,
    // unless the teacher names them. Their page is as good as seen now, or the time since would be given back
    // on top.
    const works = (
      await db.execute<{ id: string }>(sql`
      UPDATE works SET state = 'started', finished_at = NULL,
        ends_at = LEAST(${latest}::timestamp,
          GREATEST(ends_at, ${now}::timestamp) + make_interval(mins => ${minutes}::int)),
        place = CASE WHEN ends_at < ${now}::timestamp
          THEN COALESCE(place, '{}'::jsonb) || jsonb_build_object('seenAt', ${now.toISOString()}::text)
          ELSE place END
      WHERE assignment_id = ${assignmentId}::uuid AND ends_at IS NOT NULL
        AND (enrollment_id = ${enrollmentId}::uuid OR (${enrollmentId}::uuid IS NULL
          AND ends_at >= ${since}::timestamp AND (state = 'started' OR finished_at >= ends_at)))
        AND NOT EXISTS (SELECT 1 FROM works later WHERE later.assignment_id = works.assignment_id
          AND later.enrollment_id = works.enrollment_id AND later.try > works.try)
      RETURNING id`)
    ).rows;

    // One student's time is theirs alone. Everyone's moves when it closes, as far as they all got. With nobody's
    // clock to move, as on paper, its day stays.
    if (enrollmentId === null && works.length > 0) {
      await db.execute(sql`
        UPDATE assignments SET due_at = GREATEST(due_at, LEAST(
          (SELECT max(ends_at) FROM works WHERE assignment_id = ${assignmentId}::uuid),
          GREATEST(due_at, ${now}::timestamp) + make_interval(mins => ${minutes}::int)))
        WHERE id = ${assignmentId}::uuid AND due_at IS NOT NULL`);
    }

    // Whoever handed it in is in the middle of it again.
    await oweTallies(db, { assignmentIds: [assignmentId] });

    return { after: { enrollmentId, minutes }, before: null, output: { works: works.length } };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
