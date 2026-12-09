import "server-only";
import { cacheTag } from "next/cache";
import {
  getGoalsCacheTag,
  getLearnerModelCacheTag,
  getUserProgressCacheTag,
  getUserSubscriptionCacheTag,
} from "../../cache/tags";
import { loadGoalMissions } from "../../sessions/missions/goal-missions";
import { loadGoalNext } from "../../sets/_utils/load-goal-next";
import { readOwnedGoal } from "./owned-goal";
import { readPreparationInputs } from "./preparation-inputs";
import { getRequestInstant } from "./request-instant";
import { readActiveSubscription } from "./subscription";
import { readUsageTotals } from "./usage-totals";

export async function readGoalNext(userId: string, goalId: string, timeZone: string) {
  "use cache: private";

  cacheTag(
    getGoalsCacheTag(userId),
    getLearnerModelCacheTag(userId),
    getUserProgressCacheTag(userId),
    getUserSubscriptionCacheTag(userId),
  );

  const [goal, now] = await Promise.all([readOwnedGoal(userId, goalId), getRequestInstant()]);

  return goal?.status === "active" ? loadGoalNext({ goal, now, timeZone }) : null;
}

export async function readGoalMissions(userId: string, goalId: string, timeZone: string) {
  "use cache: private";

  cacheTag(
    getGoalsCacheTag(userId),
    getLearnerModelCacheTag(userId),
    getUserProgressCacheTag(userId),
    getUserSubscriptionCacheTag(userId),
  );

  const [goal, now, next] = await Promise.all([
    readOwnedGoal(userId, goalId),
    getRequestInstant(),
    readGoalNext(userId, goalId, timeZone),
  ]);

  if (!goal || !next) {
    return [];
  }

  return loadGoalMissions({
    goal,
    next,
    now,
    readPreparation: () => readPreparationInputs(userId, goalId),
    readSubscription: () => readActiveSubscription(userId),
    readUsage: () => readUsageTotals(userId),
  });
}
