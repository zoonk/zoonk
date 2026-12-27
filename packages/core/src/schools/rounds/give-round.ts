import "server-only";
import { type TestRound } from "@zoonk/db";
import { parseIsoDay, toIsoDay } from "@zoonk/utils/calendar-day";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, refuse } from "../access/define-school-capability";
import { startFollowingRounds } from "../due/start-due-work";
import { isWindowOver } from "../tests/may-read-results";
import { holdDraftRound, holdRound, moveRoundOn, readRoundTests } from "./hold-round";

const ofRound = z.strictObject({ roundId: uuidSchema() });

/** Whether its last day went by, on the office's own clock. */
export function isRoundOver({
  lastDay,
  now,
  timeZone,
}: {
  lastDay: TestRound["lastDay"];
  now: Date;
  timeZone: string;
}): boolean {
  return lastDay !== null && isWindowOver({ lastDay: toIsoDay(lastDay), now, timeZone });
}

/**
 * Gives it to every class of its grades and subjects. What it asks is the same for all of them from here on, and
 * each class gets a test of its own, which its teacher gives on a day of theirs.
 */
export const giveRound = defineSchoolChange({
  area: "rounds",
  input: ofRound,
  name: "giveRound",
  output: z.object({}),
  run: async ({ db, now, school: { timeZone } }, { roundId }) => {
    const round = await holdDraftRound(db, roundId);
    const { firstDay, lastDay, title } = round;
    const tests = await readRoundTests(db, roundId);

    if (!firstDay || !lastDay) {
      return refuse("noDays");
    }

    if (isRoundOver({ lastDay, now, timeZone })) {
      return refuse("dayPassed");
    }

    if (tests.length === 0 || tests.some(({ questions }) => questions.length === 0)) {
      return refuse("noQuestions");
    }

    await moveRoundOn(db, { givenAt: now, now, round });

    return {
      after: { days: [toIsoDay(firstDay), toIsoDay(lastDay)], tests: tests.length, title },
      before: null,
      output: {},
    };
  },
  starts: startFollowingRounds,
  target: ({ roundId }) => ({ round: roundId }),
});

/** Another last day, until the one it has goes by: from then on what everyone got is known. */
export const moveRound = defineSchoolChange({
  area: "rounds",
  input: ofRound.extend({ lastDay: z.iso.date() }),
  name: "moveRound",
  output: z.object({}),
  run: async ({ db, now, school: { timeZone } }, { lastDay, roundId }) => {
    const round = await holdRound(db, roundId);
    const { firstDay, givenAt, lastDay: before, title } = round;

    if (!givenAt || !firstDay || !before) {
      return refuse("notGiven");
    }

    if (isRoundOver({ lastDay: before, now, timeZone })) {
      return refuse("roundOver");
    }

    const next = parseIsoDay(lastDay);

    if (next < firstDay || isRoundOver({ lastDay: next, now, timeZone })) {
      return refuse("dayPassed");
    }

    await moveRoundOn(db, { lastDay: next, now, round });
    return { after: { lastDay, title }, before: { lastDay: toIsoDay(before) }, output: {} };
  },
  starts: startFollowingRounds,
  target: ({ roundId }) => ({ round: roundId }),
});

/**
 * Takes it back to be changed and given again. The office asks first whether a class has it, and one that got it at
 * this very moment keeps it, as a test of its own teacher's.
 */
export const takeBackRound = defineSchoolChange({
  area: "rounds",
  input: ofRound,
  name: "takeBackRound",
  output: z.object({}),
  run: async ({ db, now }, { roundId }) => {
    const round = await holdRound(db, roundId);

    if (!round.givenAt) {
      return refuse("notGiven");
    }

    // Another one is being made already, maybe from this one.
    if (await db.query.testRounds.findFirst({ where: { givenAt: { isNull: true } } })) {
      return refuse("otherDraft");
    }

    await moveRoundOn(db, { givenAt: null, now, round });
    return { after: { given: false }, before: { given: true, title: round.title }, output: {} };
  },
  starts: startFollowingRounds,
  target: ({ roundId }) => ({ round: roundId }),
});
