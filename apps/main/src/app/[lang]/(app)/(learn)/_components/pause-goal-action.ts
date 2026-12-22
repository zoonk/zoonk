"use server";

import { type LearnerSummary } from "@zoonk/core/learner/summary/learner-summary-contract";
import { setGoalStatusAction } from "@zoonk/learner-web/frame/goal-status-action";
import { readLearnerSummary } from "@zoonk/learner-web/lib/learner/read-learner-summary";

/** Null when the goal couldn't be paused. */
export async function pauseGoalAction(goalId: string): Promise<LearnerSummary | null> {
  return (await setGoalStatusAction(goalId, "paused")) === "saved" ? readLearnerSummary() : null;
}
