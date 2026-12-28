import "server-only";
import { type Goal, type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { type TestEventContext } from "../../analytics/test-event-catalog";
import { testEventContext } from "../../analytics/test-events";
import {
  LANGUAGE_LEVEL_TEST_OFFER,
  type LevelTestResult,
} from "../../language/level-test/level-test-contract";
import {
  readLevelTestAttempts,
  readLevelTestDetails,
} from "../../language/level-test/read-level-test-summary";
import { readPlacementAttempt } from "../../learner/placement/_utils/placement-attempt-record";
import { levelTestReceipt } from "./test-out-receipt";

function clearResult(result: LevelTestResult | undefined, receipt: string) {
  if (!result || levelTestReceipt(result.attemptId) !== receipt) {
    return result;
  }

  const { startLevel: _startLevel, startingSkill: _startingSkill, ...assessment } = result;

  return { ...assessment, changeId: null, lessonsSkipped: 0, levelsSkipped: [] };
}

function restoreLevelTest(details: Goal["details"], receipt: string) {
  const goal = { details };
  const { attempt, completedAttempt, lastResult } = readLevelTestAttempts(goal);
  const levelTest = readLevelTestDetails(goal);

  const result = attempt?.result && clearResult(attempt.result, receipt);
  const completed = completedAttempt?.result && clearResult(completedAttempt.result, receipt);
  const latest = clearResult(lastResult, receipt);

  if (
    result === attempt?.result &&
    completed === completedAttempt?.result &&
    latest === lastResult
  ) {
    return null;
  }

  return {
    ...levelTest,
    ...(attempt && result && { attempt: { ...attempt, result } }),
    ...(completedAttempt &&
      completed && { completedAttempt: { ...completedAttempt, result: completed } }),
    ...(latest && { lastResult: latest }),
  };
}

function testContextFromReceipt({
  details,
  goal,
  receipt,
}: {
  details: Goal["details"];
  goal: Parameters<typeof testEventContext>[0];
  receipt: string;
}): TestEventContext {
  const [kindOrId, value] = receipt.split(":");

  // A level's test-out undone from the time its sitting lived on the goal.
  if (kindOrId === "levelTestOut") {
    return testEventContext(goal, { attemptId: value, questions: null, test: "level_test_out" });
  }

  if (kindOrId === "levelTest") {
    return testEventContext(goal, {
      attemptId: value === "onboarding" ? null : value,
      questions: LANGUAGE_LEVEL_TEST_OFFER.total,
      test: "language",
    });
  }

  if (kindOrId === "focusTest") {
    return testEventContext(goal, { attemptId: value, questions: null, test: "focus" });
  }

  const { attempt } = readPlacementAttempt({ details });
  const courseAttempt = attempt?.id === kindOrId ? attempt : null;
  const part = Number(value) || 1;

  return testEventContext(goal, {
    attemptId: kindOrId,
    part,
    parts: courseAttempt ? 1 : null,
    questions: courseAttempt?.search.questions ?? null,
    test: "course",
  });
}

export async function undoTestOutResult({
  goal,
  receipt,
  tx,
}: {
  goal: Pick<Goal, "id" | "planRevealedAt" | "userId">;
  receipt: string;
  tx: TransactionClient;
}): Promise<TestEventContext | null> {
  const { id: goalId } = goal;

  const { details } = foundRow(
    await tx.query.goals.findFirst({ columns: { details: true }, where: { id: goalId } }),
  );

  if (!isJsonObject(details)) {
    return null;
  }

  const levelTest = receipt.startsWith("levelTest") ? restoreLevelTest(details, receipt) : null;

  if (levelTest) {
    foundRow(
      await tx
        .update(tables.goals)
        .set({ details: { ...details, levelTest } })
        .where(eq(tables.goals.id, goalId))
        .returning({ id: tables.goals.id }),
    );
  }

  return testContextFromReceipt({ details, goal, receipt });
}
