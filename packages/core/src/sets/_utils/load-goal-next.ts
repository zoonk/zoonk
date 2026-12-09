import "server-only";
import { type Goal } from "@zoonk/db";
import { type GoalNext } from "../set-contract";

/**
 * Internal, for a worker with no session: `goal` is one its caller authorized, at the instant it
 * authorized it. Null when the goal has nothing to go on to, such as while its plan is built.
 */
export function loadGoalNext(_input: { goal: Goal; now: Date }): Promise<GoalNext | null> {
  return Promise.resolve(null);
}
