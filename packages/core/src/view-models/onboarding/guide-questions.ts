import { isProfileQuestion } from "../../profile/questions/profile-question-rules";
import { type OnboardingStep } from "./onboarding-contract";

const FLOW_STEPS: ReadonlySet<OnboardingStep> = new Set(["buddy", "placement", "plan"]);

/** Which of the counts a learner is told a question belongs to: the goal's own, or About you's. */
export function guideQuestionGroup(step: OnboardingStep): "aboutYou" | "goal" | null {
  if (FLOW_STEPS.has(step)) {
    return null;
  }

  return isProfileQuestion(step) ? "aboutYou" : "goal";
}
