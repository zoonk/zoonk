import "server-only";
import { prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import {
  getGoalsCacheTag,
  getLearnerModelCacheTag,
  getUserProgressCacheTag,
  getUserSubscriptionCacheTag,
} from "../../cache/tags";
import { toIdKey } from "../../library/_utils/shared-rows";
import { readPathItems } from "../../plans/path/path-items";
import { getPlanSkillIds } from "../../sessions/_utils/review-skills";
import { loadGoalMissions } from "../../sessions/missions/goal-missions";
import { completeGoalNext, loadSetAgenda } from "../../sets/_utils/load-goal-next";
import { loadSetFacts } from "../../sets/_utils/set-facts";
import { readGoalPlan } from "../_utils/read-goal-plan";
import { listToConfirm } from "../_utils/skill-claims";
import { readClaimEvents } from "./claim-events";
import { readOwnedGoal } from "./owned-goal";
import { readPreparationInputs } from "./preparation-inputs";
import { getRequestInstant } from "./request-instant";
import { readSavedPlan } from "./saved-plan";
import { readActiveSubscription } from "./subscription";
import { readUsageTotals } from "./usage-totals";

function tagGoalDay(userId: string) {
  cacheTag(
    getGoalsCacheTag(userId),
    getLearnerModelCacheTag(userId),
    getUserProgressCacheTag(userId),
    getUserSubscriptionCacheTag(userId),
  );
}

async function readGoalSetContext(userId: string, goalId: string, timeZone: string) {
  "use cache: private";

  tagGoalDay(userId);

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

  return facts ? { facts, goal, now } : null;
}

export async function readGoalAgenda(userId: string, goalId: string, timeZone: string) {
  "use cache: private";

  tagGoalDay(userId);

  const context = await readGoalSetContext(userId, goalId, timeZone);

  if (!context) {
    return null;
  }

  return loadSetAgenda({
    ...context,
    client: prisma,
    readReviewClaims: async () => {
      const skills = toIdKey(getPlanSkillIds(context.facts));
      return skills.length > 0 ? listToConfirm(await readClaimEvents(userId, goalId, skills)) : [];
    },
    readReviewPlan: () => readGoalPlan(goalId),
  });
}

export async function readGoalNext(userId: string, goalId: string, timeZone: string) {
  "use cache: private";

  tagGoalDay(userId);

  const [context, agenda] = await Promise.all([
    readGoalSetContext(userId, goalId, timeZone),
    readGoalAgenda(userId, goalId, timeZone),
  ]);

  return context && agenda ? completeGoalNext({ ...context, client: prisma }, agenda) : null;
}

export async function readGoalMissions(userId: string, goalId: string, timeZone: string) {
  "use cache: private";

  tagGoalDay(userId);

  const [goal, now, next] = await Promise.all([
    readOwnedGoal(userId, goalId),
    getRequestInstant(),
    readGoalAgenda(userId, goalId, timeZone),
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
