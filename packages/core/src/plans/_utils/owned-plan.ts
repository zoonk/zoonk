import "server-only";
import { type TransactionClient, prisma, related } from "@zoonk/db";
import { isValidTimeZone } from "@zoonk/utils/time-zone";
import { cacheTag } from "next/cache";
import {
  getGoalsCacheTag,
  getLearnerModelCacheTag,
  getUserSubscriptionCacheTag,
} from "../../cache/tags";
import { readSavedPlan } from "../../learner/facts/saved-plan";
import { getOwnedGoal } from "../../learner/get-owned-goal";
import { getRequestProgressDateContext } from "../../progress/get-request-date-context";
import { getLearnerSession } from "../../users/get-session";
import { type PlanChangeView } from "../plan-view-contract";
import { CHANGE_GOAL_COLUMNS, toPlanChangeView } from "./plan-change-view";
import { type PlanContext, loadPlanContext } from "./plan-context";
import { loadPlanAtToken } from "./plan-token";

export type OwnedPlan =
  | { context: PlanContext; status: "ready" }
  | { status: "notFound" | "unauthorized" };

/** The signed-in learner's plan; another learner's goal reads as not found. */
export async function findOwnedPlan({
  goalId,
  timeZone,
}: {
  goalId: string;
  timeZone?: string | null;
}): Promise<OwnedPlan> {
  const session = await getLearnerSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const context = await loadPlanAtToken(goalId, { timeZone });

  return context?.goal.userId === session.user.id &&
    (!session.site || context.goal.organizationId === session.site.organizationId)
    ? { context, status: "ready" }
    : { status: "notFound" };
}

export async function loadOwnedPlanContext(
  goalId: string,
): Promise<
  { context: PlanContext; now: Date; status: "ready" } | { status: "notFound" | "unauthorized" }
> {
  const [owned, { currentInstant, timeZone }] = await Promise.all([
    getOwnedGoal(goalId),
    getRequestProgressDateContext(),
  ]);

  if (owned.status !== "ready") {
    return owned;
  }

  cacheTag(
    getGoalsCacheTag(owned.userId),
    getLearnerModelCacheTag(owned.userId),
    getUserSubscriptionCacheTag(owned.userId),
  );

  const goalZone = owned.goal.timezone;

  const context = await loadPlanContext({
    goal: owned.goal,
    now: currentInstant,
    saved: await readSavedPlan(owned.userId, goalId),
    timeZone: goalZone && isValidTimeZone(goalZone) ? goalZone : timeZone,
  });

  if (!context) {
    return { status: "notFound" };
  }

  return { context, now: currentInstant, status: "ready" };
}

export async function loadPlanChangeView(
  changeId: string,
  tx: TransactionClient = prisma,
): Promise<PlanChangeView> {
  const change = await tx.orm.public.PlanChange.where({ id: changeId })
    .include("plan", (plans) =>
      plans.select("version").include("goal", (goals) => goals.select(...CHANGE_GOAL_COLUMNS)),
    )
    .firstOrThrow();

  const { goal, version } = related(change.plan);

  return toPlanChangeView({ change, goal: related(goal), planVersion: version });
}
