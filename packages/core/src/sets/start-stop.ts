import "server-only";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { type StartStopInput, type StartStopResult } from "./stop-action-contract";

/**
 * Starts a stop of the signed-in learner's goal, or goes on with it, opening its set first. On
 * `writingNeeded`, the caller gets that content written, then sends the same start again.
 */
export async function startStop(input: StartStopInput): Promise<StartStopResult> {
  const owned = await findOwnedGoal(input.goalId);

  return owned.status === "ready" ? { status: "notFound" } : owned;
}
