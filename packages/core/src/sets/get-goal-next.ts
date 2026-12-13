import "server-only";
import { readGoalNext, readStudyZone } from "../learner/facts/goal-next";
import { getOwnedGoal } from "../learner/get-owned-goal";
import { type GoalNextResult } from "./set-contract";

/** What comes next in the signed-in learner's goal. It makes no write: starting a stop opens its set. */
export async function getGoalNext({
  goalId,
  timeZone,
}: {
  goalId: string;
  timeZone?: string;
}): Promise<GoalNextResult> {
  "use cache: private";

  const owned = await getOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const { goal, userId } = owned;

  if (goal.status !== "active") {
    return { status: "goalNotActive" };
  }

  const next = await readGoalNext(userId, goalId, await readStudyZone(userId, goalId, timeZone));

  return next ? { next, status: "ready" } : { status: "planNotReady" };
}
