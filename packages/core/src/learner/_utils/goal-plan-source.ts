import "server-only";
import { type PlanItem, type TransactionClient, db } from "@zoonk/db";

export type PlanItemRow = Pick<
  PlanItem,
  "chapterId" | "id" | "kind" | "lessonId" | "skillId" | "status" | "titleSnapshot"
>;

export type GoalPlanSource = { graph: unknown; items: PlanItemRow[]; settings: unknown };

export function loadSavedGoalPlanSource(
  goalId: string,
  tx: TransactionClient = db,
): Promise<GoalPlanSource | null> {
  return tx.query.plans
    .findFirst({
      columns: { graph: true, settings: true },
      where: { goalId },
      with: {
        items: {
          columns: {
            chapterId: true,
            id: true,
            kind: true,
            lessonId: true,
            skillId: true,
            status: true,
            titleSnapshot: true,
          },
          orderBy: { position: "asc" },
        },
      },
    })
    .then((row) => row ?? null);
}
