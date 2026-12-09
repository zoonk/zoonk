import "server-only";
import { prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import {
  getGoalsCacheTag,
  getLearnerModelCacheTag,
  getUserProgressCacheTag,
  getUserSubscriptionCacheTag,
} from "../../cache/tags";
import { readPathItems } from "../../plans/path/path-items";
import { loadGoalMissions } from "../../sessions/missions/goal-missions";
import { buildGoalNext } from "../../sets/_utils/load-goal-next";
import { loadSetFacts } from "../../sets/_utils/set-facts";
import { readGoalPlan } from "../_utils/read-goal-plan";
import { readOwnedGoal } from "./owned-goal";
import { readPreparationInputs } from "./preparation-inputs";
import { getRequestInstant } from "./request-instant";
import { readSavedPlan } from "./saved-plan";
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

  const [goal, now, plan] = await Promise.all([
    readOwnedGoal(userId, goalId),
    getRequestInstant(),
    readSavedPlan(userId, goalId),
  ]);

  if (goal?.status !== "active" || !plan?.items.length) {
    return null;
  }

  const [path, subscription] = await Promise.all([
    readPathItems(userId, goalId),
    readActiveSubscription(userId),
  ]);

  const facts = await loadSetFacts({
    goal,
    known: { path, plan, subscribed: subscription !== null },
    now,
    timeZone,
  });

  return (
    facts &&
    buildGoalNext({ client: prisma, facts, goal, now, readReviewPlan: () => readGoalPlan(goalId) })
  );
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
    readItems: () => readPathItems(userId, goalId),
    readPreparation: () => readPreparationInputs(userId, goalId),
    readSubscription: () => readActiveSubscription(userId),
    readUsage: () => readUsageTotals(userId),
  });
}
