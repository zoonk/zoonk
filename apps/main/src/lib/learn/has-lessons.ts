import "server-only";
import { readLearnerSummary } from "@/lib/learner/read-learner-summary";

/** The frame's summary, read once for the request, already says it for the active goal. */
export async function hasLessons(goalId: string): Promise<boolean> {
  const summary = await readLearnerSummary();
  return summary?.activeGoalId === goalId && summary.places.lessons;
}
