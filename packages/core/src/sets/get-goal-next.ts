import "server-only";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag, getLearnerModelCacheTag, getUserProgressCacheTag } from "../cache/tags";
import { getRequestInstant } from "../learner/facts/request-instant";
import { getOwnedGoal } from "../learner/get-owned-goal";
import { loadGoalNext } from "./_utils/load-goal-next";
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

  cacheTag(
    getGoalsCacheTag(userId),
    getLearnerModelCacheTag(userId),
    getUserProgressCacheTag(userId),
  );

  if (goal.status !== "active") {
    return { status: "goalNotActive" };
  }

  const next = await loadGoalNext({ goal, now: await getRequestInstant(), timeZone });

  return next ? { next, status: "ready" } : { status: "planNotReady" };
}
