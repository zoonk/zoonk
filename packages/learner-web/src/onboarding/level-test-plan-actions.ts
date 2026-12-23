"use server";

import { finishLanguageLevelTest } from "@zoonk/core/language/level-test/finish-language-level-test";
import {
  type LanguageLevelTestView,
  type LevelTestResult,
} from "@zoonk/core/language/level-test/level-test-contract";
import { startLanguageLevelTest } from "@zoonk/core/language/level-test/start-language-level-test";
import { getNextLevelTestOut } from "@zoonk/core/learner/test-out/next-level-test-out";
import { type OnboardingMissionsView } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { readLevelTestView } from "./level-test-view";

/** Opens a level test, or answers with the one already open. */
export async function startLevelTestAttemptAction(
  goalId: Unchecked<string>,
): Promise<LanguageLevelTestView | null> {
  if (!isUuid(goalId)) {
    return null;
  }

  const result = await startLanguageLevelTest({ goalId });
  return result.status === "ready" ? result.test : null;
}

/** Null when it wasn't saved. */
export async function finishLevelTestAttemptAction(
  goalId: Unchecked<string>,
  attemptId: Unchecked<string>,
): Promise<{
  nextTestOutLevel: string | null;
  onboardingMissions: OnboardingMissionsView | null;
  result: LevelTestResult | null;
} | null> {
  if (!isUuid(goalId) || !isUuid(attemptId)) {
    return null;
  }

  const finished = await finishLanguageLevelTest(goalId, attemptId);

  if (finished.status !== "ready") {
    return null;
  }

  const nextTestOutLevel = await getNextLevelTestOut(goalId);

  return {
    nextTestOutLevel,
    onboardingMissions: finished.onboardingMissions,
    result: finished.result ?? null,
  };
}

/** The open attempt, when one is; read-only. */
export async function getLevelTestAttemptAction(
  goalId: Unchecked<string>,
): Promise<LanguageLevelTestView | null> {
  return isUuid(goalId) ? readLevelTestView(goalId) : null;
}
