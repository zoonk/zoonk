import "server-only";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { type SkipStopInput, type SkipStopResult } from "./stop-action-contract";

export async function skipStop(input: SkipStopInput): Promise<SkipStopResult> {
  const owned = await findOwnedGoal(input.goalId);

  return owned.status === "ready" ? { status: "notFound" } : owned;
}
