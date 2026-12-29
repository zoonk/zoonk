import "server-only";
import { type TransactionClient, db } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag, getLearnerModelCacheTag } from "../../cache/tags";
import { readStageIds } from "../../plans/path/saved-stage-ids";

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
    .then((plan) => (plan ? { ...plan, items: readStageIds(plan) } : null));
}

export type SavedPlan = NonNullable<Awaited<ReturnType<typeof loadSavedPlan>>>;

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
