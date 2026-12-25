import "server-only";
import { findOwnedGoal } from "../learner/_utils/owned-goal";

export type GoalGenerationIdResult =
  | { generationId: string | null; status: "ready" }
  | { status: "notFound" | "unauthorized" };

/** Uncached: a wait polls it until a run is saved on the goal. */
export async function getGoalGenerationId({
  goalId,
}: {
  goalId: string;
}): Promise<GoalGenerationIdResult> {
  const owned = await findOwnedGoal(goalId);

  return owned.status === "ready"
    ? { generationId: owned.goal.generationRunId, status: "ready" }
    : owned;
}
