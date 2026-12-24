import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag, getLearnerModelCacheTag } from "../../cache/tags";

export function loadSavedPlan(goalId: string, client: TransactionClient = prisma) {
  return client.orm.public.Plan.where({ goalId })
    .include("items", (items) =>
      items
        .orderBy((item) => item.position.asc())
        .select(
          "chapterId",
          "completedAt",
          "facts",
          "id",
          "kind",
          "lessonId",
          "lessons",
          "minutes",
          "position",
          "skillId",
          "stage",
          "status",
          "titleSnapshot",
        ),
    )
    .first();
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

  // oxlint-disable-next-line typescript/no-unsafe-assignment -- Only readPlanRow encodes this JsonValue. Validating the graph here would repeat the readers' work.
  return plan ? { ...plan, graph: JSON.parse(plan.graph) } : null;
}
