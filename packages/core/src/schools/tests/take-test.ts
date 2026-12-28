import "server-only";
import { type Work, type WorkAnswer, eq, foundRow, matching, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { shaped } from "../access/shaped";
import { answerQuestions } from "../work/answer-questions";
import { holdWork } from "../work/hold-work";
import { openTry } from "../work/open-try";
import { toJson } from "../work/to-json";
import { findLatestTry } from "../work/work-decision";
import { endTry } from "./end-try";
import { keepTestFromEnding, readTest } from "./hold-test";
import { findNextFirst, showOpen, testAnswerSchema } from "./own-questions";
import { findOwnTest, readOwnTries, toVariant } from "./own-test";
import {
  type TestClock,
  isTimeUp,
  isTryOver,
  moveClock,
  readClock,
  startClock,
} from "./test-clock";

const STUDENT = ["student"] as const;
const LONGEST_ANSWER_MS = 3_600_000;

function toSaved({ endsAt, ...place }: TestClock) {
  return { endsAt, place: toJson(place) };
}

const startedSchema = z.object({ workId: uuidSchema() });

/** Starts the clock. Opening it again, or in two tabs, goes on with the same one. */
export const startTest = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  input: z.strictObject({ assignmentId: uuidSchema() }),
  isOnPhone: true,
  isOwnWork: true,
  name: "startTest",
  needsLessons: true,
  output: startedSchema,
  run: async (given, { assignmentId }) => {
    const { db, now } = given;
    await keepTestFromEnding(db, assignmentId);
    const own = await findOwnTest(given, assignmentId);

    if (!own) {
      return refuse("notForYou");
    }

    const { isYearOpen, sheet, student, test } = own;

    if (!isYearOpen) {
      return refuse("yearClosed");
    }

    const { row, rules } = test;
    const { state, works } = await readOwnTries({ db, now, student, test });

    if (state !== "open") {
      return refuse(state);
    }

    // A try whose time ran out with nobody there is over before another one starts.
    const latest = findLatestTry(works);

    if (latest && isTryOver({ closesAt: row.dueAt, now, work: latest })) {
      await endTry({ db, finishedAt: latest.endsAt ?? now, workId: latest.id });
    }

    const variant = toVariant(sheet);
    const workId = await openTry({ assignmentId, db, now, student, variant });
    const clock = startClock({ closesAt: row.dueAt, minutes: rules.minutes, now });

    // Only the one that starts it sets the clock.
    await db
      .update(tables.works)
      .set(toSaved(clock))
      .where(matching.works({ endsAt: { isNull: true }, id: workId, place: { isNull: true } }));

    return { after: {}, before: null, output: { workId } };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});

/** A try still going, with its clock as of now. Refused once its time is up, which also ends it. */
async function holdRunning({ db, now, workId }: { db: SchoolsDb; now: Date; workId: string }) {
  const held = await holdWork(db, workId);

  if (held?.assignment.kind !== "test") {
    return refuse("notATest");
  }

  const { assignment, work } = held;
  const clock = moveClock({ clock: readClock(work), closesAt: assignment.dueAt, now });
  const isOver = work.state !== "started" || isTimeUp(clock, now);
  return { assignment, clock, isOver, work };
}

/** What a page says of time only orders its own student's answers, and never outside their try. */
function toMoment({ at, now, startedAt }: { at: string; now: Date; startedAt: Date }): Date {
  const said = Math.max(new Date(at).getTime(), startedAt.getTime());
  return new Date(Math.min(said, now.getTime()));
}

/** Whether what's here for this question was said then or later: the same answer again, or one it replaced. */
async function hasSaidSince(
  db: SchoolsDb,
  { questionId, saidAt, workId }: { questionId: string; saidAt: Date; workId: string },
): Promise<boolean> {
  const later = await db.$count(
    tables.workAnswers,
    matching.workAnswers({ answeredAt: { gte: saidAt }, questionKey: questionId, workId }),
  );

  return later > 0;
}

const beatSchema = z.object({
  isOver: z.boolean(),
  leftMs: z.number().nullable(),
  /** What the year's first test asks after this answer. Null when that was the last, and for any other. */
  next: shaped("TestQuestion").nullable(),
  now: z.iso.datetime(),
});

function toOver(now: Date) {
  return { isOver: true, leftMs: 0, next: null, now: now.toISOString() };
}

/** Ends a try whose time ran out while its page was asking for something else. */
async function endLate({ db, now, work }: { db: SchoolsDb; now: Date; work: Work }) {
  await endTry({ db, finishedAt: work.endsAt ?? now, workId: work.id });
  return { after: {}, before: null, output: toOver(now) };
}

async function saveClock(
  db: SchoolsDb,
  { clock, workId }: { clock: TestClock; workId: string },
): Promise<void> {
  foundRow(
    await db
      .update(tables.works)
      .set(toSaved(clock))
      .where(eq(tables.works.id, workId))
      .returning({ id: tables.works.id }),
  );
}

function toBeat({ endsAt }: TestClock, now: Date) {
  return {
    isOver: false,
    leftMs: endsAt ? Math.max(0, endsAt.getTime() - now.getTime()) : null,
    next: null,
    now: now.toISOString(),
  };
}

/** The page saying it's still there, and hearing how much time is left by the server's clock. */
export const beatTest = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  input: z.strictObject({ workId: uuidSchema() }),
  isOnPhone: true,
  isOwnWork: true,
  name: "beatTest",
  needsLessons: true,
  output: beatSchema,
  run: async ({ db, now }, { workId }) => {
    const { clock, isOver, work } = await holdRunning({ db, now, workId });

    if (isOver) {
      return endLate({ db, now, work });
    }

    await saveClock(db, { clock, workId });

    return { after: {}, before: null, output: toBeat(clock, now) };
  },
  target: ({ workId }) => ({ work: workId }),
});

/**
 * One answer, or none once they cleared it, which can change until it's handed in, and the last one said counts, whichever arrives last: at or
 * before the moment of the one that's here, it changes nothing. Nothing says whether it's right. One that comes after the time and a minute's grace ends the test with what
 * was saved.
 */
export const answerTest = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  input: z.strictObject({
    answer: testAnswerSchema.nullable(),
    /** When they said it, by the server's clock as their page last heard it. */
    at: z.iso.datetime(),
    durationMs: z.int().min(0),
    questionId: uuidSchema(),
    submissionId: uuidSchema(),
    workId: uuidSchema(),
  }),
  isOnPhone: true,
  isOwnWork: true,
  name: "answerTest",
  needsLessons: true,
  output: beatSchema,
  run: async (
    { db, now, school },
    { answer, at, durationMs, questionId, submissionId, workId },
  ) => {
    const { assignment, clock, isOver, work } = await holdRunning({ db, now, workId });

    if (isOver) {
      return endLate({ db, now, work });
    }

    const test = await readTest(db, assignment.id);

    if (!test) {
      return refuse("notATest");
    }

    const { isFirst } = test.rules;
    const saidAt = isFirst ? now : toMoment({ at, now, startedAt: work.startedAt });
    let replaced: WorkAnswer[] = [];

    if (isFirst) {
      const said = await db.query.workAnswers.findMany({ where: { workId } });
      const isAgain = said.some((one) => one.submissionId === submissionId);

      if (!isAgain && findNextFirst(said, test) !== questionId) {
        return refuse("otherQuestion");
      }
    } else if (await hasSaidSince(db, { questionId, saidAt, workId })) {
      return { after: {}, before: null, output: toBeat(clock, now) };
    } else {
      replaced = await db
        .delete(tables.workAnswers)
        .where(matching.workAnswers({ questionKey: questionId, workId }))
        .returning();
    }

    const [recorded] = await answerQuestions({
      answers: [
        {
          answer,
          answeredAt: saidAt,
          durationMs: Math.min(durationMs, LONGEST_ANSWER_MS),
          questionId,
          submissionId,
          via: "screen",
          work,
        },
      ],
      assignmentId: assignment.id,
      db,
      replaced,
      timeZone: school.timeZone,
    });

    if (recorded?.status === "refused") {
      return refuse("otherQuestion");
    }

    await saveClock(db, { clock, workId });

    const beat = toBeat(clock, now);

    if (!isFirst) {
      return { after: {}, before: null, output: beat };
    }

    const answers = await db.query.workAnswers.findMany({ where: { workId } });
    const [next = null] = showOpen({ answers, test, variant: work.variant ?? "A" });
    return { after: {}, before: null, output: { ...beat, next } };
  },
  target: ({ workId }) => ({ work: workId }),
});

export const handInTest = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  input: z.strictObject({ workId: uuidSchema() }),
  isOnPhone: true,
  isOwnWork: true,
  name: "handInTest",
  needsLessons: true,
  output: z.object({}),
  run: async ({ db, now }, { workId }) => {
    const { isOver, work } = await holdRunning({ db, now, workId });
    await endTry({ db, finishedAt: isOver ? (work.endsAt ?? now) : now, workId });
    return { after: {}, before: null, output: {} };
  },
  target: ({ workId }) => ({ work: workId }),
});
