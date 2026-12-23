"use server";

import { type LearnerSummary } from "@zoonk/core/learner/summary/learner-summary-contract";
import { updateLearningProfile } from "@zoonk/core/profile/update-learning-profile";
import { type Unchecked } from "@zoonk/utils/unchecked";
import { isUuid } from "@zoonk/utils/uuid";
import { readLearnerSummary } from "../lib/learner/read-learner-summary";

/** Null when the goal didn't become the active one, such as one archived on another device. */
export async function switchGoalAction(goalId: Unchecked<string>): Promise<LearnerSummary | null> {
  if (!isUuid(goalId)) {
    return null;
  }

  const updated = await updateLearningProfile({ activeGoalId: goalId });
  return updated.status === "updated" ? readLearnerSummary() : null;
}
