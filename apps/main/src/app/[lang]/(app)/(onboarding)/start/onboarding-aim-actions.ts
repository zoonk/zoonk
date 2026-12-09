"use server";

import { logRefusedInput } from "@/lib/refused-input";
import { changeGoalPlan } from "@zoonk/core/plans/change-goal-plan";
import { planChangeInputSchema } from "@zoonk/core/plans/plan-contract";
import { getOnboarding } from "@zoonk/core/view-models/onboarding/get-onboarding";
import { type OnboardingView } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { isUuid } from "@zoonk/utils/uuid";

/** The time question shows the aim with the plan it sizes, so it reads the onboarding again. */
export async function changeOnboardingAimAction(
  goalId: string,
  aim: unknown,
  language: string,
): Promise<OnboardingView | null> {
  const input = planChangeInputSchema.safeParse({ operations: [{ aim, kind: "setAim" }] });

  if (!input.success || !isUuid(goalId)) {
    logRefusedInput("changeOnboardingAimAction", input.error);
    return null;
  }

  const changed = await changeGoalPlan({ goalId, input: input.data });

  if (changed.status !== "applied") {
    return null;
  }

  const onboarding = await getOnboarding({
    goalId,
    locale: getSupportedLocaleFromLanguage(language),
  });

  return onboarding.status === "ready" ? onboarding.onboarding : null;
}

export async function readFirstLessonAction(
  goalId: string,
): Promise<OnboardingView["firstLesson"]> {
  const result = await getOnboarding({ goalId });

  if (result.status !== "ready") {
    throw new Error("Could not read onboarding");
  }

  return result.onboarding.firstLesson;
}
