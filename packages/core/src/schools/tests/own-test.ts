import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type SchoolActor, defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { shaped } from "../access/shaped";
import { type FoundTarget } from "../access/targets";
import { signedQuestionsSchema } from "../places/signing-schema";
import { listRoundTakers } from "../rounds/round-takers";
import { readSignedQuestions } from "../signing/read-signing";
import { findStudentInClass } from "../work/student-in-class";
import { findLatestTry } from "../work/work-decision";
import { type ReadTest, readTest } from "./hold-test";
import { listLevels, showOpen } from "./own-questions";
import { findOwnTestState } from "./own-state";
import { countFirst } from "./pick-test";
import { isTryOver, moveClock, readClock } from "./test-clock";

const STUDENT = ["student"] as const;

const testToTakeSchema = z.object({
  /** They ended a try before, and have another one. */
  isAgain: z.boolean(),
  /** The year's first: each question follows from the last answer, so there's no going back. */
  isFirst: z.boolean(),
  /** A voice asks it: whoever takes it doesn't read yet. */
  isHeard: z.boolean(),
  isLarge: z.boolean(),
  minutes: z.int().nullable(),
  /** The moment by the server's clock, which tells what was said first from what was said last. */
  now: z.iso.datetime(),
  /** Theirs, once they start. */
  open: z
    .object({
      /** By the server's clock, for a page whose own may be wrong. Null for no clock. */
      leftMs: z.number().nullable(),
      questions: z.array(shaped("TestQuestion")),
      workId: uuidSchema(),
    })
    .nullable(),
  questions: z.int(),
  /** Its teacher shared what everyone got. */
  seesResults: z.boolean(),
  signed: signedQuestionsSchema.nullable(),
  state: z.enum(["closed", "done", "early", "open"]),
  title: z.string(),
});

export type TestToTake = z.output<typeof testToTakeSchema>;

/** The test as it was given to this student: nothing for a draft, one on paper, or somebody else's. */
export async function findOwnTest(
  {
    actor: { personId },
    db,
    now,
    school,
    target: { classId },
  }: {
    actor: Pick<SchoolActor, "personId">;
    db: SchoolsDb;
    now: Date;
    school: SchoolFacts;
    target: Pick<FoundTarget, "classId">;
  },
  assignmentId: string,
) {
  const [found, test] = [
    await findStudentInClass({ classId, db, now, personId, school }),
    await readTest(db, assignmentId),
  ];

  const takers =
    test?.row.roundTestId && (await listRoundTakers(db, [assignmentId])).get(assignmentId);

  // Another grade's of the same class, or one they sat in the class they came from.
  if (found && takers && !takers.has(found.student.id)) {
    return null;
  }

  const sheet = test?.rules.sheets.find(({ enrollmentId }) => enrollmentId === found?.student.id);

  return found && test?.isGiven && test.rules.way === "screens"
    ? { ...found, sheet: sheet ?? null, test }
    : null;
}

/** A student's tries at a test, and what they can do with it now. */
export async function readOwnTries({
  db,
  now,
  student,
  test: { row, rules },
}: {
  db: SchoolsDb;
  now: Date;
  student: { id: string };
  test: ReadTest;
}) {
  const works = await db.query.works.findMany({
    where: { assignmentId: row.id, enrollmentId: student.id },
  });

  return { state: findOwnTestState({ now, rules, test: row, works }), works };
}

/** Whoever joined after it was given gets the first version. */
export function toVariant(sheet: { variant: string } | null): string {
  return sheet?.variant ?? "A";
}

/** A test on a screen as its student sees it. It starts nothing, and says nothing about right or wrong. */
export const seeTestToTake = defineSchoolRead({
  area: "learning",
  audiences: STUDENT,
  input: z.strictObject({ assignmentId: uuidSchema() }),
  isOnPhone: true,
  name: "seeTestToTake",
  needsLessons: true,
  output: testToTakeSchema.nullable(),
  run: async (given, { assignmentId }) => {
    const { actor, db, now, school } = given;
    const own = await findOwnTest(given, assignmentId);

    if (!own) {
      return null;
    }

    const { sheet, student, test } = own;
    const { row, rules } = test;
    const { state, works } = await readOwnTries({ db, now, student, test });
    const closesAt = row.dueAt;
    const latest = findLatestTry(works);
    const going = latest && !isTryOver({ closesAt, now, work: latest }) ? latest : null;
    const variant = toVariant(sheet);
    const asked = test.content.versions[variant] ?? [];

    const answers = going
      ? await db.query.workAnswers.findMany({ where: { workId: going.id } })
      : [];

    const endsAt = going && moveClock({ clock: readClock(going), closesAt, now }).endsAt;

    return {
      isAgain: latest !== null && going === null,
      isFirst: rules.isFirst,
      isHeard: test.content.questions.some(({ heard }) => heard),
      isLarge: sheet?.isLarge ?? false,
      minutes: rules.minutes,
      now: now.toISOString(),
      open: going && {
        leftMs: endsAt && Math.max(0, endsAt.getTime() - now.getTime()),
        questions: showOpen({ answers, test, variant }),
        workId: going.id,
      },
      questions: rules.isFirst ? countFirst(listLevels(test)) : asked.length,
      seesResults: row.resultsAt !== null && row.resultsAt <= now,
      signed: await readSignedQuestions({
        classSubjectId: row.classSubjectId,
        db,
        personId: actor.personId,
        questions: test.content.questions,
        school,
      }),
      state,
      title: row.title ?? "",
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
