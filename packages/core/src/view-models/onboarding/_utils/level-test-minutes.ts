import "server-only";
import { type GoalKind } from "@zoonk/db";
import { findBankRow, readBank } from "../../../language/level-test/_utils/level-test-bank";
import { LANGUAGE_LEVEL_TEST_OFFER } from "../../../language/level-test/level-test-contract";
import { type OnboardingStep } from "../onboarding-contract";

/** A language goal's level test, when its setup offers one and the language has one written. */
export async function readLevelTestMinutes({
  goal: { kind, language, targetLanguage },
  steps,
}: {
  goal: { kind: GoalKind; language: string; targetLanguage?: string | null };
  steps: readonly OnboardingStep[];
}): Promise<number | null> {
  if (kind !== "language" || !targetLanguage || !steps.includes("placement")) {
    return null;
  }

  const bank = readBank(await findBankRow({ language, targetLanguage }));
  return bank && LANGUAGE_LEVEL_TEST_OFFER.estimatedMinutes;
}
