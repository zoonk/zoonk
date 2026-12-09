import "server-only";
import { getOwnedGoal } from "../learner/get-owned-goal";
import { type GoalNextResult } from "./set-contract";

/** What comes next in the signed-in learner's goal. It makes no write: starting a stop opens its set. */
export async function getGoalNext({
  goalId,
}: {
  goalId: string;
  timeZone?: string;
}): Promise<GoalNextResult> {
  "use cache: private";

  const owned = await getOwnedGoal(goalId);

  return owned.status === "ready" ? { status: "notFound" } : owned;
}
