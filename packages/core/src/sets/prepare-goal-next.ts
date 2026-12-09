import "server-only";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { type PrepareGoalNextInput, type PrepareGoalNextResult } from "./stop-action-contract";

export async function prepareGoalNext(input: PrepareGoalNextInput): Promise<PrepareGoalNextResult> {
  const owned = await findOwnedGoal(input.goalId);

  return owned.status === "ready" ? { status: "notFound" } : owned;
}
