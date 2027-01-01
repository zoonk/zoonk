import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag, getLearnerModelCacheTag } from "../../cache/tags";
import { readAdmittedGoal } from "../../learner/facts/owned-goal";
import { getRequestInstant } from "../../learner/facts/request-instant";
import { type SavedPlan, loadSavedPlan, readSavedPlan } from "../../learner/facts/saved-plan";
import { type PlanContext, loadPlanContext } from "../_utils/plan-context";
import { buildPath, readPathItem } from "./build-path";
import { loadPathInputs } from "./load-path-inputs";
import { type PathItem } from "./path-item";
import { hasCurrentPath, hasSavedPath } from "./path-key";

function toPathItems(items: SavedPlan["items"]): PathItem[] {
  return items.flatMap((item) => readPathItem(item) ?? []);
}

async function projectPath({
  client = db,
  context,
  now,
}: {
  client?: TransactionClient;
  context: PlanContext;
  now: Date;
}) {
  if (context.goal.kind !== "explain" && context.state.graph.skills.length === 0) {
    return { bases: [], graph: context.state.graph, items: [] };
  }

  const { bases, input } = await loadPathInputs({
    client,
    context,
    now,
    state: context.state,
    wording: "read",
  });

  const { graph, items } = buildPath(input);
  return { bases, graph, items };
}

async function readPathProjection(userId: string, goalId: string) {
  "use cache: private";

  cacheTag(getGoalsCacheTag(userId), getLearnerModelCacheTag(userId));

  const [goal, now, saved] = await Promise.all([
    readAdmittedGoal(userId, goalId),
    getRequestInstant(),
    readSavedPlan(userId, goalId),
  ]);

  const context = goal ? await loadPlanContext({ goal, now, saved }) : null;
  return context ? projectPath({ context, now }) : null;
}

export async function loadPlanPathData({ context, now }: { context: PlanContext; now: Date }) {
  if (!hasCurrentPath(context.plan.inputsKey)) {
    const projected = await readPathProjection(context.goal.userId, context.goal.id);
    return projected ?? projectPath({ context, now });
  }

  return {
    bases: undefined,
    graph: context.state.graph,
    items: context.items.flatMap((item) => readPathItem(item) ?? []),
  };
}

/** A goal's path in order, read fresh for writes and workflow steps; null without a plan. */
export async function loadPathItems({
  client = db,
  goalId,
  saved,
}: {
  client?: TransactionClient;
  goalId: string;
  saved?: SavedPlan;
}): Promise<PathItem[] | null> {
  const plan = saved ?? (await loadSavedPlan(goalId, client));

  if (!plan) {
    return null;
  }

  // A transaction reads the path as it stands, since a rebuilt one is worked out on connections of its own.
  const isSaved = client === db ? hasCurrentPath : hasSavedPath;

  if (isSaved(plan.inputsKey)) {
    return toPathItems(plan.items);
  }

  const goal = await client.query.goals.findFirst({ where: { id: goalId } });

  const now = new Date();
  const context = goal ? await loadPlanContext({ goal, now, saved: plan }) : null;

  if (!context) {
    return null;
  }

  const { items } = await projectPath({ client, context, now });
  return items;
}

/** The GET read of the path, after ownership is authorized. */
export async function readPathItems(userId: string, goalId: string): Promise<PathItem[] | null> {
  "use cache: private";

  cacheTag(getGoalsCacheTag(userId), getLearnerModelCacheTag(userId));

  const plan = await readSavedPlan(userId, goalId);

  if (!plan) {
    return null;
  }

  if (hasCurrentPath(plan.inputsKey)) {
    return toPathItems(plan.items);
  }

  const projected = await readPathProjection(userId, goalId);
  return projected?.items ?? null;
}
