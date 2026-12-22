import { type LearnerSummaryState } from "@zoonk/learner-web/lib/learner/learner-snapshot";

export function hasAccount(learner: LearnerSummaryState): boolean {
  return learner.status === "ready" && !learner.summary.identity.isAnonymous;
}
