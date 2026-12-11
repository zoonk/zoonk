"use client";

import { fetchLearnerSummary } from "@/lib/learner/learner-summary-response";
import { type GoalContentCountry } from "@zoonk/core/goals/country-contract";

/** The goal's own rebuild state, read from the learner summary as Android's Plan follows it. Throws when it can't be read. */
export async function readGoalRebuild(goalId: string): Promise<GoalContentCountry["rebuild"]> {
  const { summary } = await fetchLearnerSummary();
  const goal = summary?.goals.find((entry) => entry.id === goalId);

  if (!goal) {
    throw new Error(`Couldn't read goal ${goalId} from the learner summary`);
  }

  return goal.contentCountry?.rebuild ?? goal.audience?.rebuild ?? "none";
}
