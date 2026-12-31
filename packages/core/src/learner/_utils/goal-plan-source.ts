import "server-only";
import { type PlanItem, type TransactionClient, db } from "@zoonk/db";

export type PlanItemRow = Pick<
  PlanItem,
  "chapterId" | "id" | "kind" | "lessonId" | "skillId" | "status" | "titleSnapshot"
> &
  Partial<Pick<PlanItem, "lessons">>;

export type GoalPlanSource = { graph: unknown; items: PlanItemRow[]; settings: unknown };

const SOURCE = {
  columns: { graph: true, settings: true },
  with: {
    items: {
      columns: {
        chapterId: true,
        id: true,
        kind: true,
        lessonId: true,
        lessons: true,
        skillId: true,
        status: true,
        titleSnapshot: true,
      },
      orderBy: { position: "asc" },
    },
  },
} as const;

export function loadSavedGoalPlanSource(
  goalId: string,
  tx: TransactionClient = db,
): Promise<GoalPlanSource | null> {
  return tx.query.plans.findFirst({ ...SOURCE, where: { goalId } }).then((row) => row ?? null);
}

/** Several goals' plans in one read, in the goals' order. */
export async function loadSavedGoalPlanSources(
  goalIds: readonly string[],
): Promise<GoalPlanSource[]> {
  const plans = await db.query.plans.findMany({
    ...SOURCE,
    columns: { ...SOURCE.columns, goalId: true },
    where: { goalId: { in: [...goalIds] } },
  });

  const byGoal = new Map(plans.map((plan) => [plan.goalId, plan]));
  return goalIds.flatMap((goalId) => byGoal.get(goalId) ?? []);
}
