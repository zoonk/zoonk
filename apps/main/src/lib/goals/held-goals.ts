import { type LearnerSummaryGoal } from "@zoonk/core/learner/summary/learner-summary-contract";
import { type SlotGoal } from "@zoonk/learn/shell/goal-slots";
import { type LearnerSummaryState } from "@zoonk/learner-web/lib/learner/learner-snapshot";

/** The goals that fill the learner's slots: those they follow now, without a quick explanation. */
export function getHeldGoals(goals: LearnerSummaryGoal[]): SlotGoal[] {
  return goals.flatMap(
    ({ displayName, id, kind, languageFlag, status, targetLanguage, targetRegion }) =>
      status === "active" && kind !== "explain"
        ? [{ displayName, id, languageFlag, targetLanguage, targetRegion }]
        : [],
  );
}

/** Null until the learner's goals are read. */
export function readHeldGoals(learner: LearnerSummaryState): SlotGoal[] | null {
  return learner.status === "ready" ? getHeldGoals(learner.summary.goals) : null;
}
