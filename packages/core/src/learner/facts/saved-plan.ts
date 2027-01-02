import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag, getLearnerModelCacheTag } from "../../cache/tags";

export function loadSavedPlan(goalId: string, client: TransactionClient = db) {
  return client.query.plans
    .findFirst({
      where: { goalId },
      with: {
        items: {
          columns: { createdAt: false, planId: false, updatedAt: false },
          orderBy: { position: "asc" },
        },
      },
    })
    .then((row) => row ?? null);
}

export type SavedPlan = NonNullable<Awaited<ReturnType<typeof loadSavedPlan>>>;

export type PlanHead = Omit<SavedPlan, "items">;

/**
 * GET-only fact after ownership authorization, for a reader of the plan's graph or settings: an exam's
 * plan can have thousands of rows, and every reader of a cached plan decodes them all.
 */
export async function readPlanHead(userId: string, goalId: string): Promise<PlanHead | null> {
  "use cache: private";

  cacheTag(getGoalsCacheTag(userId), getLearnerModelCacheTag(userId));

  return db.query.plans.findFirst({ where: { goalId } }).then((row) => row ?? null);
}

/** Flight decodes every nested skill on every cache hit. Keep the JSON column together until use. */
async function readPlanRow(userId: string, goalId: string) {
  "use cache: private";

  cacheTag(getGoalsCacheTag(userId), getLearnerModelCacheTag(userId));

  const plan = await loadSavedPlan(goalId);
  return plan ? { ...plan, graph: JSON.stringify(plan.graph) } : null;
}

/** GET-only fact after ownership authorization; writes must read fresh. Items are in plan order. */
export async function readSavedPlan(userId: string, goalId: string): Promise<SavedPlan | null> {
  const plan = await readPlanRow(userId, goalId);

  // Only readPlanRow encodes this value. Validating the graph here would repeat the readers' work.
  return plan ? { ...plan, graph: JSON.parse(plan.graph) } : null;
}
