import "server-only";
import { type Work } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { shaped } from "../access/shaped";
import { findOpenTry } from "../work/open-try";
import { findStudentInClass } from "../work/student-in-class";
import { type ReadTest, readTest } from "./hold-test";
import { type ShownTestQuestion, listLevels, showOpen } from "./own-questions";
import { countFirst } from "./pick-test";
import { isLeftOver, moveClock, readClock } from "./test-clock";

const STUDENT = ["student"] as const;

const testToTakeSchema = z.object({
  /** The year's first: each question follows from the last answer, so there's no going back. */
  isFirst: z.boolean(),
  isLarge: z.boolean(),
  minutes: z.int().nullable(),
  /** Theirs, once they start. */
  open: z
    .object({
      /** By the server's clock, for a page whose own may be wrong. Null for no clock. */
      leftMs: z.number().nullable(),
      questions: z.array(shaped<ShownTestQuestion>("TestQuestion")),
      workId: uuidSchema(),
    })
    .nullable(),
  questions: z.int(),
  /** Its teacher shared what everyone got. */
  seesResults: z.boolean(),
  state: z.enum(["closed", "done", "early", "open"]),
  title: z.string(),
});

export type TestToTake = z.output<typeof testToTakeSchema>;

/** The test as it was given to this student: nothing for a draft, one on paper, or somebody else's. */
export async function findOwnTest({
  assignmentId,
  classId,
  db,
  personId,
}: {
  assignmentId: string;
  classId: string | null;
  db: SchoolsDb;
  personId: string;
}) {
  const [found, test] = [
    await findStudentInClass({ classId, db, personId }),
    await readTest(db, assignmentId),
  ];

  const sheet = test?.rules.sheets.find(({ enrollmentId }) => enrollmentId === found?.student.id);

  return found && test?.isGiven && test.rules.way === "screens"
    ? { ...found, sheet: sheet ?? null, test }
    : null;
}

/** Whoever joined after it was given gets the first version. */
export function toVariant(sheet: { variant: string } | null): string {
  return sheet?.variant ?? "A";
}

export function getState({
  now,
  test: {
    row: { dueAt, opensAt },
    rules: { tries },
  },
  works,
}: {
  now: Date;
  test: ReadTest;
  works: readonly Work[];
}): TestToTake["state"] {
  const { latest, next } = findOpenTry(works);

  if (latest && !isLeftOver({ closesAt: dueAt, now, work: latest })) {
    return "open";
  }

  if (next > tries || (latest && works.length >= tries)) {
    return "done";
  }

  if (opensAt && now < opensAt) {
    return "early";
  }

  return dueAt && now > dueAt ? "closed" : "open";
}

/** A test on a screen as its student sees it. It starts nothing, and says nothing about right or wrong. */
export const seeTestToTake = defineSchoolRead({
  area: "learning",
  audiences: STUDENT,
  input: z.strictObject({ assignmentId: uuidSchema() }),
  name: "seeTestToTake",
  output: testToTakeSchema.nullable(),
  run: async ({ actor, db, now, target }, { assignmentId }) => {
    const own = await findOwnTest({
      assignmentId,
      classId: target.classId,
      db,
      personId: actor.personId,
    });

    if (!own) {
      return null;
    }

    const { sheet, student, test } = own;

    const works = await db.work.findMany({ where: { assignmentId, enrollmentId: student.id } });
    const state = getState({ now, test, works });
    const { latest } = findOpenTry(works);
    const variant = toVariant(sheet);
    const asked = test.content.versions[variant] ?? [];

    const answers =
      state === "open" && latest
        ? await db.workAnswer.findMany({ where: { workId: latest.id } })
        : [];

    const clock = latest && moveClock({ clock: readClock(latest), closesAt: test.row.dueAt, now });

    return {
      isFirst: test.rules.isFirst,
      isLarge: sheet?.isLarge ?? false,
      minutes: test.rules.minutes,
      open:
        state === "open" && latest
          ? {
              leftMs: clock?.endsAt ? Math.max(0, clock.endsAt.getTime() - now.getTime()) : null,
              questions: showOpen({ answers, test, variant }),
              workId: latest.id,
            }
          : null,
      questions: test.rules.isFirst ? countFirst(listLevels(test)) : asked.length,
      seesResults: test.row.resultsAt !== null && test.row.resultsAt <= now,
      state,
      title: test.row.title ?? "",
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
