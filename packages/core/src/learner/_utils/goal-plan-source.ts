import "server-only";
import { type Filter, type PlanItem, type TransactionClient, prisma } from "@zoonk/db";

export type PlanItemRow = Pick<
  PlanItem,
  "chapterId" | "id" | "kind" | "lessonId" | "skillId" | "status" | "titleSnapshot"
>;

export type GoalPlanSource = { graph: unknown; items: PlanItemRow[]; settings: unknown };

function planSources(tx: TransactionClient, where: Filter<"Plan">) {
  return tx.orm.public.Plan.where(where)
    .select("graph", "settings")
    .include("items", (items) =>
      items
        .orderBy((item) => item.position.asc())
        .select("chapterId", "id", "kind", "lessonId", "skillId", "status", "titleSnapshot"),
    );
}

export function loadSavedGoalPlanSource(
  goalId: string,
  tx: TransactionClient = prisma,
): Promise<GoalPlanSource | null> {
  return planSources(tx, (plan) => plan.goalId.eq(goalId)).first();
}

/** Several goals' plans in one statement. */
export async function loadSavedGoalPlanSources(
  goalIds: readonly string[],
): Promise<GoalPlanSource[]> {
  return planSources(prisma, (plan) => plan.goalId.in([...goalIds])).all();
}
