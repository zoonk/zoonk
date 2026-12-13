import "server-only";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { readGoalNext } from "../learner/facts/goal-next";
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

  const next = await readGoalNext(userId, goalId, getAnswerTimeZone({ goal, timeZone }));

  return next ? { next, status: "ready" } : { status: "planNotReady" };
}
