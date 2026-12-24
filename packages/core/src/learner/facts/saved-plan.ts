import "server-only";
import { type TransactionClient, param, preparedRead, prisma } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getGoalsCacheTag, getLearnerModelCacheTag } from "../../cache/tags";

const readPlanWithItems = preparedRead({ goalId: param.uuid }, (values) =>
  prisma.orm.public.Plan.where({ goalId: values.goalId })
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
    .prepared.first(),
);

export function loadSavedPlan(goalId: string, client: TransactionClient = prisma) {
  return readPlanWithItems({ goalId }, client);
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
