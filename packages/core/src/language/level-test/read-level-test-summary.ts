import { type Goal } from "@zoonk/db";
import { CEFR_LEVELS, parseCefrScore } from "@zoonk/utils/cefr";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { getTestStartingLevel } from "../levels/skill-level-rules";
import {
  levelTestOutLevelSchema,
  levelTestProgressSchema,
  levelTestResultSchema,
} from "./level-test-contract";
import { countAsked } from "./level-test-rules";

const attemptStateSchema = z.object({
  attempt: levelTestProgressSchema.optional(),
  completedAttempt: levelTestProgressSchema.optional(),
  lastResult: levelTestResultSchema.optional(),
  usedConfirmations: z.array(z.string()).default([]),
});

export function readLevelTestDetails(goal: Pick<Goal, "details">) {
  const test = isJsonObject(goal.details) ? goal.details.levelTest : null;
  return isJsonObject(test) ? test : {};
}

export function readLevelTestAttempts(goal: Pick<Goal, "details">) {
  return attemptStateSchema.safeParse(readLevelTestDetails(goal)).data ?? { usedConfirmations: [] };
}

function readOpenAttempt({ attempt }: ReturnType<typeof readLevelTestAttempts>) {
  return attempt?.attemptId && !attempt.result
    ? {
        answered: countAsked(attempt.answers),
        id: attempt.attemptId,
        testOutLevel: attempt.testOutLevel,
      }
    : null;
}

export function readLevelTestSummary(goal: Pick<Goal, "details">) {
  const progress = readLevelTestAttempts(goal);
  const { lastResult } = progress;
  const details = isJsonObject(goal.details) ? goal.details : {};

  const score =
    getTestStartingLevel(details) ??
    parseCefrScore(details.level === "advanced" ? "B2" : details.level);

  const skipped = lastResult?.levelsSkipped ?? [];
  const current = score === null ? null : Math.floor(score);

  const highestKnown = Math.max(
    current ?? -1,
    ...skipped.map((level) => CEFR_LEVELS.indexOf(level)),
  );

  const eligibleTestOutLevels =
    current === null || (progress.attempt && !progress.attempt.result)
      ? []
      : levelTestOutLevelSchema.options.filter((level) => {
          const index = CEFR_LEVELS.indexOf(level);
          return index >= current && index <= highestKnown + 1 && !skipped.includes(level);
        });

  return { attempt: readOpenAttempt(progress), eligibleTestOutLevels, result: lastResult ?? null };
}
