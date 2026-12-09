import "server-only";
import { getLearnerSummary } from "@zoonk/core/learner/summary/get-learner-summary";

export async function hasCompletedLessons(goalId: string): Promise<boolean> {
  const summary = await getLearnerSummary();
  return summary?.activeGoalId === goalId && summary.places.completedLessons;
}
