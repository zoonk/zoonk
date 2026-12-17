import "server-only";
import {
  type PathOnboardingView,
  getPathOnboarding,
} from "@zoonk/core/view-models/onboarding/get-onboarding";

/**
 * Until the plan's Start is pressed, its reveal offers the setup questions left behind. Once lesson
 * 1 was started the goal lists only the plan ahead, so the whole list is asked for.
 */
export async function hasQuestionsLeft({
  goal,
  planRevealed,
  steps,
}: Pick<PathOnboardingView, "goal" | "planRevealed" | "steps">): Promise<boolean> {
  if (planRevealed || steps.length > 1) {
    return !planRevealed;
  }

  const whole = await getPathOnboarding({ goalId: goal.id, tailor: true });
  return whole.status === "ready" && whole.onboarding.steps.length > 1;
}
