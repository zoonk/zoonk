import { type Filter, asc, type tables } from "@zoonk/db";

type PlanItems = typeof tables.planItems;

export function nextPlanLessonQuery(goalId: string) {
  return {
    orderBy: (row: PlanItems) => [asc(row.position), asc(row.id)],
    where: { kind: "lesson", plan: { goalId }, status: "todo" } satisfies Filter<"planItems">,
  };
}
