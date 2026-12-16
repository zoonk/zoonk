import "server-only";
import { getOwnedGoal } from "../get-owned-goal";
import {
  type PlacementState,
  loadPlacementState,
  readPlacementDay,
} from "./_utils/load-placement-state";
import { getOwnLevel } from "./placement-contract";

export type GoalPlacementResult =
  | { placement: PlacementState; status: "ready" }
  | { status: "notFound" }
  | { status: "unauthorized" };

/** Uncached flow read. */
export async function getGoalPlacement({
  goalId,
}: {
  goalId: string;
}): Promise<GoalPlacementResult> {
  const owned = await getOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const placement = await loadPlacementState({
    goalId,
    ownLevel: getOwnLevel({ goal: owned.goal }),
    today: await readPlacementDay(owned.goal),
    userId: owned.userId,
  });

  return { placement, status: "ready" };
}
