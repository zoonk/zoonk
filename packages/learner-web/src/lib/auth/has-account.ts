import { type LearnerSummaryState } from "../learner/learner-snapshot";

export function hasAccount(learner: LearnerSummaryState): boolean {
  return learner.status === "ready" && !learner.summary.identity.isAnonymous;
}
