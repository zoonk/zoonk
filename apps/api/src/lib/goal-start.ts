import { type OnboardingMissionsView } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";

/** A started goal with the learner's onboarding missions after the start. */
export function toGoalStart<Goal extends object>({
  goal,
  onboardingMissions,
}: {
  goal: Goal;
  onboardingMissions: OnboardingMissionsView | null;
}) {
  return { ...goal, onboardingMissions };
}
