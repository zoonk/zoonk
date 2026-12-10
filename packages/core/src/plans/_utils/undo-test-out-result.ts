import "server-only";
import { type Goal, type TransactionClient } from "@zoonk/db";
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
import { levelTestOutReceipt, levelTestReceipt } from "./test-out-receipt";

function clearResult(result: LevelTestResult | undefined, receipt: string) {
  return result && levelTestReceipt(result.attemptId) === receipt
    ? { ...result, changeId: null, lessonsSkipped: 0, levelsSkipped: [] }
    : result;
}

function restoreLevelTest(details: Goal["details"], receipt: string) {
  const goal = { details };
  const { attempt, completedAttempt, lastResult, testOut } = readLevelTestAttempts(goal);
  const levelTest = readLevelTestDetails(goal);

  if (testOut?.result && levelTestOutReceipt(testOut.id) === receipt) {
    return {
      ...levelTest,
      testOut: { ...testOut, result: { ...testOut.result, planItemIds: [], topicsSkipped: [] } },
    };
  }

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

  if (kindOrId === "levelTestOut") {
    const { testOut } = readLevelTestAttempts({ details });

    return testEventContext(goal, {
      attemptId: value,
      questions: testOut && testOut.id === value ? testOut.questions.length : null,
      test: "level_test_out",
    });
  }

  if (kindOrId === "levelTest") {
    return testEventContext(goal, {
      attemptId: value === "onboarding" ? null : value,
      questions: LANGUAGE_LEVEL_TEST_OFFER.total,
      test: "language",
    });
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

  const { details } = await tx.goal.findUniqueOrThrow({
    select: { details: true },
    where: { id: goalId },
  });

  if (!isJsonObject(details)) {
    return null;
  }

  const levelTest = receipt.startsWith("levelTest") ? restoreLevelTest(details, receipt) : null;

  if (levelTest) {
    await tx.goal.update({ data: { details: { ...details, levelTest } }, where: { id: goalId } });
  }

  return testContextFromReceipt({ details, goal, receipt });
}
