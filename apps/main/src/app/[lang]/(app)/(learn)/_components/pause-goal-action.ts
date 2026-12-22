"use server";

import { type LearnerSummary } from "@zoonk/core/learner/summary/learner-summary-contract";
import { readLearnerSummary } from "@zoonk/learner-web/lib/learner/read-learner-summary";
import { setGoalStatusAction } from "./goal-status-action";

/** Null when the goal couldn't be paused. */
export async function pauseGoalAction(goalId: string): Promise<LearnerSummary | null> {
  return (await setGoalStatusAction(goalId, "paused")) === "saved" ? readLearnerSummary() : null;
}
