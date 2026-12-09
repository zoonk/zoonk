import { toGoalPathView } from "../../../goals/_utils/goal-view";
import { type GoalPathView } from "../../../goals/goal-contract";
import { type OnboardingView } from "../onboarding-contract";
import { type PathOnboardingStep } from "../onboarding-steps";

export type PathOnboardingView = Omit<
  OnboardingView,
  | "decidesWhatFollows"
  | "goal"
  | "recommendedMinutes"
  | "startsOnRecommended"
  | "steps"
  | "timeChoices"
> & { decidesWhatFollows: PathOnboardingStep[]; goal: GoalPathView; steps: PathOnboardingStep[] };

export function toPathOnboardingView({
  goal,
  recommendedMinutes: _recommendedMinutes,
  startsOnRecommended: _startsOnRecommended,
  timeChoices: _timeChoices,
  ...onboarding
}: OnboardingView): PathOnboardingView {
  return {
    ...onboarding,
    decidesWhatFollows: onboarding.decidesWhatFollows.filter((step) => step !== "schedule"),
    goal: toGoalPathView(goal),
    steps: onboarding.steps.filter((step) => step !== "schedule"),
  };
}
