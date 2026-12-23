"use server";

import { type LearnerSummary } from "@zoonk/core/learner/summary/learner-summary-contract";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { readLearnerSummary } from "../lib/learner/read-learner-summary";
import { setGoalStatusAction } from "./goal-status-action";

/** Null when the goal couldn't be paused. */
export async function pauseGoalAction(goalId: Unchecked<string>): Promise<LearnerSummary | null> {
  return (await setGoalStatusAction(goalId, "paused")) === "saved" ? readLearnerSummary() : null;
}
