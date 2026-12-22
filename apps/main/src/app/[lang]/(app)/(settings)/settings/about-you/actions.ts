"use server";

import { type OnboardingMissionsView } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { answerProfileQuestion } from "@zoonk/core/profile/questions/answer-profile-question";
import { profileAnswerInputSchema } from "@zoonk/core/profile/questions/profile-question-contract";
import { logRefusedInput } from "@zoonk/learner-web/lib/refused-input";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";

/** Null when it wasn't saved. */
export async function answerProfileQuestionAction(
  input: unknown,
  language: string,
): Promise<{ onboardingMissions: OnboardingMissionsView | null } | null> {
  const parsed = profileAnswerInputSchema.safeParse(input);

  if (!parsed.success) {
    await logRefusedInput("answerProfileQuestionAction", parsed.error);
    return null;
  }

  const result = await answerProfileQuestion({
    input: parsed.data,
    locale: getSupportedLocaleFromLanguage(language),
  });

  return result.status === "saved" ? { onboardingMissions: result.onboardingMissions } : null;
}
