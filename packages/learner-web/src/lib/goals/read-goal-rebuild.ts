"use client";

import { type GoalRebuild } from "@zoonk/core/goals/country-contract";
import { fetchLearnerSummary } from "../learner/learner-summary-response";

/** The goal's own rebuild state, read from the learner summary as Android's All stages follows it. Throws when it can't be read. */
export async function readGoalRebuild(goalId: string): Promise<GoalRebuild> {
  const { summary } = await fetchLearnerSummary();
  const goal = summary?.goals.find((entry) => entry.id === goalId);

  if (!goal) {
    throw new Error(`Couldn't read goal ${goalId} from the learner summary`);
  }

  return goal.rebuild;
}
