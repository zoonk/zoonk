import "server-only";
import { findActiveGoalId } from "../goals/_utils/goal-view";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { readGoalStops } from "../learner/facts/goal-next";
import { readAdmittedGoal } from "../learner/facts/owned-goal";
import { getLearnerSession } from "../users/get-session";
import { type OnboardingMissionsView } from "./onboarding-missions-contract";
import { loadOnboardingMissionsView } from "./onboarding-missions-view";

export type OnboardingMissionsResult =
  | { onboardingMissions: OnboardingMissionsView | null; status: "ready" }
  | { status: "unauthorized" };

/**
 * Internal: `userId` comes from the session. The projection with the learner's current goal. The
 * missions teach Zoonk's own app across every goal, so a company's site has none.
 */
export async function readOnboardingMissions(
  userId: string,
  organizationId?: string,
): Promise<OnboardingMissionsView | null> {
  if (organizationId) {
    return null;
  }

  const goalId = await findActiveGoalId(userId);
  const current = goalId ? await readAdmittedGoal(userId, goalId) : null;
  const active = current?.status === "active" ? current : null;

  const stops = active
    ? await readGoalStops(userId, active.id, getAnswerTimeZone({ goal: active }))
    : null;

  return loadOnboardingMissionsView({ goalId: active?.id, stops, userId });
}

/** The signed-in learner's onboarding missions, guests included; null when they have none. */
export async function getOnboardingMissions(): Promise<OnboardingMissionsResult> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  return {
    onboardingMissions: await readOnboardingMissions(session.user.id, session.site?.organizationId),
    status: "ready",
  };
}
