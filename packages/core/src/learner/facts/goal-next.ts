import "server-only";
import { type Goal, db } from "@zoonk/db";
import { cacheTag } from "next/cache";
import {
  getAllowanceCacheTag,
  getGoalsCacheTag,
  getLearnerModelCacheTag,
  getUserProgressCacheTag,
  getUserSubscriptionCacheTag,
} from "../../cache/tags";
import { toIdKey } from "../../library/_utils/shared-rows";
import { readGoalBlueprint } from "../../library/exams/read-exam-blueprint";
import {
  type PlanPath,
  loadPlanPath,
  readPathItems,
  readPlanPath,
} from "../../plans/path/path-items";
import { getPlanSkillIds } from "../../sessions/_utils/review-skills";
import { loadGoalMissionPicks, toGoalMissions } from "../../sessions/missions/goal-missions";
import { completeGoalNext, loadPathAgenda } from "../../stops/_utils/goal-agenda";
import { loadPathFacts } from "../../stops/_utils/path-facts";
import { getLearnerSession } from "../../users/get-session";
import { getStudyTimeZone } from "../_utils/goal-time-zone";
import { readGoalPlan } from "../_utils/read-goal-plan";
import { listToConfirm } from "../_utils/skill-claims";
import { readClaimEvents } from "./claim-events";
import { readAdmittedGoal } from "./owned-goal";
import { readPracticeMistakes } from "./practice-mistakes";
import { readPreparationInputs } from "./preparation-inputs";
import { getRequestInstant } from "./request-instant";
import { readActiveSubscription } from "./subscription";
import { readUsageTotals } from "./usage-totals";

export function tagGoalDay(userId: string) {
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
  const [goal, now] = await Promise.all([readAdmittedGoal(userId, goalId), getRequestInstant()]);
  return getStudyTimeZone({ goal, now, timeZone });
}

/** An owned goal as it's studied now: in the zone its days follow, at the request's instant. */
export async function readStudiedGoal(goal: Goal, timeZone?: string) {
  const [timezone, now] = await Promise.all([
    readStudyZone(goal.userId, goal.id, timeZone),
    getRequestInstant(),
  ]);

  return { goal: { ...goal, timezone }, now };
}

async function loadPathContext({
  goalId,
  readPlan,
  timeZone,
  userId,
}: {
  goalId: string;
  readPlan: () => Promise<PlanPath>;
  timeZone: string;
  userId: string;
}) {
  tagGoalDay(userId);

  const [saved, now, { path, plan }, session, subscription] = await Promise.all([
    readAdmittedGoal(userId, goalId),
    getRequestInstant(),
    readPlan(),
    getLearnerSession(),
    readActiveSubscription(userId),
  ]);

  if (!saved || !plan?.items.length) {
    return null;
  }

  const goal = { ...saved, timezone: timeZone };

  const facts = await loadPathFacts({
    goal,
    known: { path, plan, subscribed: subscription !== null },
    now,
    readBlueprint: () => readGoalBlueprint(goal),
    timeZone,
  });

  return facts ? { facts, goal, isGuest: Boolean(session?.user.isAnonymous), now } : null;
}

export async function readGoalPathContext(userId: string, goalId: string, timeZone: string) {
  "use cache: private";

  return loadPathContext({
    goalId,
    readPlan: () => readPlanPath(userId, goalId),
    timeZone,
    userId,
  });
}

/**
 * The same for a capability that reads the path once, inside its own private cache. Keeping a long
 * plan for other readers costs more than reading it.
 */
export function loadGoalPathContext(userId: string, goalId: string, timeZone: string) {
  return loadPathContext({ goalId, readPlan: () => loadPlanPath(goalId), timeZone, userId });
}

export type GoalPathContext = NonNullable<Awaited<ReturnType<typeof readGoalPathContext>>>;

export function toAgendaContext(userId: string, goalId: string, context: GoalPathContext) {
  return {
    ...context,
    client: db,
    lessonUsage: { isGuest: context.isGuest, read: () => readUsageTotals(userId, null) },
    readBlueprint: () => readGoalBlueprint(context.goal),
    readReviewClaims: async () => {
      const skills = toIdKey(getPlanSkillIds(context.facts));
      return skills.length > 0 ? listToConfirm(await readClaimEvents(userId, goalId, skills)) : [];
    },
    readReviewPlan: () => readGoalPlan(goalId),
  };
}

/** The goal's current stops, shared by its next read, the missions and the learner summary. */
export async function readGoalStops(userId: string, goalId: string, timeZone: string) {
  "use cache: private";

  tagGoalDay(userId);

  const context = await readGoalPathContext(userId, goalId, timeZone);

  return context ? loadPathAgenda(toAgendaContext(userId, goalId, context)) : null;
}

export async function readGoalNext(userId: string, goalId: string, timeZone: string) {
  "use cache: private";

  tagGoalDay(userId);

  const [context, stops] = await Promise.all([
    readGoalPathContext(userId, goalId, timeZone),
    readGoalStops(userId, goalId, timeZone),
  ]);

  if (!context || !stops) {
    return null;
  }

  return completeGoalNext(toAgendaContext(userId, goalId, context), stops);
}

/** The day's mission picks with how much of each was done; they rest only on which stops are left. */
export async function readGoalMissionPicks(userId: string, goalId: string, timeZone: string) {
  "use cache: private";

  tagGoalDay(userId);

  const [goal, now] = await Promise.all([readAdmittedGoal(userId, goalId), getRequestInstant()]);

  if (!goal) {
    return [];
  }

  return loadGoalMissionPicks({
    goal: { ...goal, timezone: timeZone },
    next: readGoalStops(userId, goalId, timeZone),
    now,
    readItems: () => readPathItems(userId, goalId),
    readMistakes: () => readPracticeMistakes(userId, goalId),
    readPreparation: () => readPreparationInputs(userId, goalId),
    readSubscription: () => readActiveSubscription(userId),
    readUsage: () => readUsageTotals(userId, null),
  });
}

export async function readGoalDay({ goal, timeZone }: { goal: Goal | null; timeZone: string }) {
  if (goal?.status !== "active") {
    return { missions: [], next: null };
  }

  const [picks, next] = await Promise.all([
    readGoalMissionPicks(goal.userId, goal.id, timeZone),
    readGoalStops(goal.userId, goal.id, timeZone),
  ]);

  return { missions: next ? toGoalMissions({ goalId: goal.id, next, picks }) : [], next };
}
