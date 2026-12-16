import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import {
  getAllowanceCacheTag,
  getGoalsCacheTag,
  getLearnerModelCacheTag,
  getUserProgressCacheTag,
  getUserSubscriptionCacheTag,
} from "../../cache/tags";
import { toIdKey } from "../../library/_utils/shared-rows";
import { readLearnerExamBlueprint } from "../../library/exams/read-exam-blueprint";
import { readPathItems } from "../../plans/path/path-items";
import { getPlanSkillIds } from "../../sessions/_utils/review-skills";
import { loadGoalMissionPicks } from "../../sessions/missions/goal-missions";
import { completeGoalNext, loadSetAgenda, sizeSetAgenda } from "../../sets/_utils/load-goal-next";
import { loadSetFacts } from "../../sets/_utils/set-facts";
import { getStudyTimeZone } from "../_utils/goal-time-zone";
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
    getAllowanceCacheTag(userId),
    getGoalsCacheTag(userId),
    getLearnerModelCacheTag(userId),
    getUserProgressCacheTag(userId),
    getUserSubscriptionCacheTag(userId),
  );
}

export async function readStudyZone(userId: string, goalId: string, timeZone?: string) {
  "use cache: private";

  tagGoalDay(userId);
  const [goal, now] = await Promise.all([readOwnedGoal(userId, goalId), getRequestInstant()]);
  return getStudyTimeZone({ goal, now, timeZone });
}

function readGoalBlueprint({
  examBlueprintId,
  language,
}: Pick<Goal, "examBlueprintId" | "language">) {
  return examBlueprintId
    ? readLearnerExamBlueprint({ blueprintId: examBlueprintId, language })
    : Promise.resolve(null);
}

async function readGoalSetContext(userId: string, goalId: string, timeZone: string) {
  "use cache: private";

  tagGoalDay(userId);

  const [saved, now, plan] = await Promise.all([
    readOwnedGoal(userId, goalId),
    getRequestInstant(),
    readSavedPlan(userId, goalId),
  ]);

  if (saved?.status !== "active" || !plan?.items.length) {
    return null;
  }

  const goal = { ...saved, timezone: timeZone };

  const [path, subscription] = await Promise.all([
    readPathItems(userId, goalId),
    readActiveSubscription(userId),
  ]);

  const facts = await loadSetFacts({
    currentOnly: true,
    goal,
    known: { path, plan, subscribed: subscription !== null },
    now,
    readBlueprint: () => readGoalBlueprint(goal),
    timeZone,
  });

  return facts ? { facts, goal, now } : null;
}

function toAgendaContext(
  userId: string,
  goalId: string,
  context: NonNullable<Awaited<ReturnType<typeof readGoalSetContext>>>,
) {
  return {
    ...context,
    client: prisma,
    readBlueprint: () => readGoalBlueprint(context.goal),
    readReviewClaims: async () => {
      const skills = toIdKey(getPlanSkillIds(context.facts));
      return skills.length > 0 ? listToConfirm(await readClaimEvents(userId, goalId, skills)) : [];
    },
    readReviewPlan: () => readGoalPlan(goalId),
  };
}

/**
 * The goal's current stops for a read that only counts on the day's Review being there, such as the
 * missions and the learner summary: a Review waiting for the day's lesson may be left unsized.
 */
export async function readGoalStops(userId: string, goalId: string, timeZone: string) {
  "use cache: private";

  tagGoalDay(userId);

  const context = await readGoalSetContext(userId, goalId, timeZone);

  return context
    ? loadSetAgenda({ ...toAgendaContext(userId, goalId, context), sized: false })
    : null;
}

export async function readGoalNext(userId: string, goalId: string, timeZone: string) {
  "use cache: private";

  tagGoalDay(userId);

  const [context, stops] = await Promise.all([
    readGoalSetContext(userId, goalId, timeZone),
    readGoalStops(userId, goalId, timeZone),
  ]);

  if (!context || !stops) {
    return null;
  }

  const input = toAgendaContext(userId, goalId, context);
  return completeGoalNext(input, sizeSetAgenda(input, stops));
}

/** The day's mission picks with how much of each was done; they rest only on which stops are left. */
export async function readGoalMissionPicks(userId: string, goalId: string, timeZone: string) {
  "use cache: private";

  tagGoalDay(userId);

  const [goal, now] = await Promise.all([readOwnedGoal(userId, goalId), getRequestInstant()]);

  if (!goal) {
    return [];
  }

  return loadGoalMissionPicks({
    goal: { ...goal, timezone: timeZone },
    next: readGoalStops(userId, goalId, timeZone),
    now,
    readItems: () => readPathItems(userId, goalId),
    readPreparation: () => readPreparationInputs(userId, goalId),
    readSubscription: () => readActiveSubscription(userId),
    readUsage: () => readUsageTotals(userId),
  });
}
