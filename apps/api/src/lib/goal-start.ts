import { type OnboardingMissionsView } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";

export function toGoalStart<Goal extends object>({
  goal,
  onboardingMissions,
}: {
  goal: Goal;
  onboardingMissions: OnboardingMissionsView | null;
}) {
  return { goal, onboardingMissions };
}
