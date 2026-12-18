import "server-only";
import { type OnboardingMissionsView } from "./onboarding-missions-contract";
import { loadOnboardingMissionsView } from "./onboarding-missions-view";
import { readTrackedMissions, settleLearnerOnboardingMissions } from "./settle-onboarding-missions";

/**
 * Internal: after an activity outside the day's blocks commits, its onboarding steps settle and
 * its response carries the missions, naming any it finished, also in an earlier settlement of the
 * same tracked activity (`trackActivityMissions`).
 */
export async function settleActivityOnboardingMissions({
  goalId = null,
  userId,
}: {
  goalId?: string | null;
  userId: string;
}): Promise<OnboardingMissionsView | null> {
  const { finished } = await settleLearnerOnboardingMissions({ userId });

  return loadOnboardingMissionsView({
    finished: readTrackedMissions() ?? finished,
    goalId,
    userId,
  });
}
