"use server";

import { markPlanRevealed } from "@zoonk/core/goals/mark-plan-revealed";
import { type OnboardingMissionsView } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";

/**
 * Expires the learner's goal reads, so the Today the browser kept is read again before it opens.
 * Null when it wasn't saved; the first press can finish an onboarding mission.
 */
export async function markPlanRevealedAction(
  goalId: Unchecked<string>,
): Promise<{ onboardingMissions: OnboardingMissionsView | null } | null> {
  if (!isUuid(goalId)) {
    return null;
  }

  const result = await markPlanRevealed(goalId);
  return result.status === "ready" ? { onboardingMissions: result.onboardingMissions } : null;
}
