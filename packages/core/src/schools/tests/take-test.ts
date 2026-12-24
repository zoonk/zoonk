import "server-only";
import { DbNull } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { shaped } from "../access/shaped";
import { answerQuestions } from "../work/answer-questions";
import { holdWork } from "../work/hold-work";
import { findOpenTry, openTry } from "../work/open-try";
import { toJson } from "../work/to-json";
import { hurryTry } from "./count-try";
import { readTest } from "./hold-test";
import { type ShownTestQuestion, findNextFirst, showOpen, testAnswerSchema } from "./own-questions";
import { findOwnTest, getState, toVariant } from "./own-test";
import {
  type TestClock,
  isLeftOver,
  isTimeUp,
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
  isOwnWork: true,
  name: "startTest",
  output: startedSchema,
  run: async ({ actor, db, now, target }, { assignmentId }) => {
    const own = await findOwnTest({
      assignmentId,
      classId: target.classId,
      db,
      personId: actor.personId,
    });

    if (!own) {
      return refuse("notForYou");
    }

    const { isYearOpen, sheet, student, test } = own;

    if (!isYearOpen) {
      return refuse("yearClosed");
    }

    const works = await db.work.findMany({ where: { assignmentId, enrollmentId: student.id } });
    const state = getState({ now, test, works });

    if (state !== "open") {
      return refuse(state);
    }

    // A try whose time ran out with nobody there is over before another one starts.
    const { latest } = findOpenTry(works);

    if (latest && isLeftOver({ closesAt: test.row.dueAt, now, work: latest })) {
      await endWork({ db, finishedAt: latest.endsAt ?? now, workId: latest.id });
    }

    const variant = toVariant(sheet);
    const workId = await openTry({ assignmentId, db, now, student, variant });
    const clock = startClock({ closesAt: test.row.dueAt, minutes: test.rules.minutes, now });

    // Only the one that starts it sets the clock.
    await db.work.updateMany({
      data: toSaved(clock),
      where: { endsAt: null, id: workId, place: { equals: DbNull } },
    });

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

/** Ends a try: what waits for the teacher goes to them, and a test all read by code is finished. */
async function endWork({
  db,
  finishedAt,
  workId,
}: {
  db: SchoolsDb;
  finishedAt: Date;
  workId: string;
}): Promise<void> {
  const waiting = await db.workAnswer.count({ where: { verdict: "waiting", workId } });

  await db.work.updateMany({
    data: { finishedAt, state: waiting > 0 ? "handedIn" : "finished" },
    where: { id: workId, state: "started" },
  });

  await hurryTry(db, { now: finishedAt, workId });
}

const beatSchema = z.object({
  isOver: z.boolean(),
  leftMs: z.number().nullable(),
  /** What the year's first test asks after this answer. Null when that was the last, and for any other. */
  next: shaped<ShownTestQuestion>("TestQuestion").nullable(),
});

const OVER = { isOver: true, leftMs: 0, next: null };

function toBeat({ endsAt }: TestClock, now: Date) {
  return {
    isOver: false,
    leftMs: endsAt ? Math.max(0, endsAt.getTime() - now.getTime()) : null,
    next: null,
  };
}

/** The page saying it's still there, and hearing how much time is left by the server's clock. */
export const beatTest = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  input: z.strictObject({ workId: uuidSchema() }),
  isOwnWork: true,
  name: "beatTest",
  output: beatSchema,
  run: async ({ db, now }, { workId }) => {
    const { clock, isOver, work } = await holdRunning({ db, now, workId });

    if (isOver) {
      await endWork({ db, finishedAt: work.endsAt ?? now, workId });
      return { after: {}, before: null, output: OVER };
    }

    await db.work.update({ data: toSaved(clock), where: { id: workId } });
    return { after: {}, before: null, output: toBeat(clock, now) };
  },
  target: ({ workId }) => ({ work: workId }),
});

/**
 * One answer, which can change until it's handed in: each time is a round of its own and the last one counts.
 * Nothing says whether it's right. One that comes after the time and a minute's grace ends the test with what
 * was saved.
 */
export const answerTest = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  input: z.strictObject({
    answer: testAnswerSchema,
    durationMs: z.int().min(0),
    questionId: uuidSchema(),
    submissionId: uuidSchema(),
    workId: uuidSchema(),
  }),
  isOwnWork: true,
  name: "answerTest",
  output: beatSchema,
  run: async ({ db, now, school }, { answer, durationMs, questionId, submissionId, workId }) => {
    const { assignment, clock, isOver, work } = await holdRunning({ db, now, workId });

    if (isOver) {
      await endWork({ db, finishedAt: work.endsAt ?? now, workId });
      return { after: {}, before: null, output: OVER };
    }

    const test = await readTest(db, assignment.id);

    if (!test) {
      return refuse("notATest");
    }

    if (test.rules.isFirst) {
      const said = await db.workAnswer.findMany({ where: { workId } });
      const isAgain = said.some((one) => one.submissionId === submissionId);

      if (!isAgain && findNextFirst(said, test) !== questionId) {
        return refuse("otherQuestion");
      }
    } else {
      // The one before goes, unless this is it, sent again by a slow line.
      await db.workAnswer.deleteMany({
        where: { questionKey: questionId, submissionId: { not: submissionId }, workId },
      });
    }

    const [recorded] = await answerQuestions({
      answers: [
        {
          answer,
          answeredAt: now,
          durationMs: Math.min(durationMs, LONGEST_ANSWER_MS),
          questionId,
          submissionId,
          via: "screen",
          work,
        },
      ],
      assignmentId: assignment.id,
      db,
      timeZone: school.timeZone,
    });

    if (recorded?.status === "refused") {
      return refuse("otherQuestion");
    }

    await db.work.update({ data: toSaved(clock), where: { id: workId } });
    const beat = toBeat(clock, now);

    if (!test.rules.isFirst) {
      return { after: {}, before: null, output: beat };
    }

    const answers = await db.workAnswer.findMany({ where: { workId } });
    const [next = null] = showOpen({ answers, test, variant: work.variant ?? "A" });
    return { after: {}, before: null, output: { ...beat, next } };
  },
  target: ({ workId }) => ({ work: workId }),
});

export const handInTest = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  input: z.strictObject({ workId: uuidSchema() }),
  isOwnWork: true,
  name: "handInTest",
  output: z.object({}),
  run: async ({ db, now }, { workId }) => {
    const { isOver, work } = await holdRunning({ db, now, workId });
    await endWork({ db, finishedAt: isOver ? (work.endsAt ?? now) : now, workId });
    return { after: {}, before: null, output: {} };
  },
  target: ({ workId }) => ({ work: workId }),
});
