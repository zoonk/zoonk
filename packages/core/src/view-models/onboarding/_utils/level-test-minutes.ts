import { type GoalKind } from "@zoonk/db";
import { LANGUAGE_LEVEL_TEST_OFFER } from "../../../language/level-test/level-test-contract";
import { type OnboardingStep } from "../onboarding-contract";

/** A language goal's level test, when its setup offers one: its questions may still be written. */
export function readLevelTestMinutes({
  goal: { kind, targetLanguage },
  steps,
}: {
  goal: { kind: GoalKind; targetLanguage?: string | null };
  steps: readonly OnboardingStep[];
}): number | null {
  return kind === "language" && targetLanguage && steps.includes("placement")
    ? LANGUAGE_LEVEL_TEST_OFFER.estimatedMinutes
    : null;
}
