import "server-only";
import { getOwnedGoal } from "../get-owned-goal";
import { type PlacementState, loadPlacementState } from "./_utils/load-placement-state";
import { getOwnLevel } from "./placement-contract";
import { type OwnLevel } from "./placement-steps";

export type GoalPlacementResult =
  | { placement: PlacementState; status: "ready" }
  | { status: "notFound" }
  | { status: "unauthorized" };

/** Uncached flow read. */
export async function getGoalPlacement({
  goalId,
  level,
}: {
  goalId: string;
  level?: OwnLevel | null;
}): Promise<GoalPlacementResult> {
  const owned = await getOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const placement = await loadPlacementState({
    goalId,
    ownLevel: getOwnLevel({ goal: owned.goal, level }),
    userId: owned.userId,
  });

  return { placement, status: "ready" };
}
