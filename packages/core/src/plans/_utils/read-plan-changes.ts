import "server-only";
import { type PlanChange, db, desc } from "@zoonk/db";

export type PlanChangeRow = Pick<
  PlanChange,
  "createdAt" | "id" | "kind" | "payload" | "reason" | "status"
>;

/** One statement, because a test's reschedule moves the plan's version and the change's together. */
export function readChangesWithUndo(
  input: { planId: string } | { changeId: string; goalId: string },
) {
  return db.query.planChanges.findMany({
    orderBy: (row) => [desc(row.createdAt), desc(row.id)],
    where:
      "changeId" in input
        ? { id: input.changeId, plan: { goalId: input.goalId } }
        : { planId: input.planId, status: { in: ["applied", "proposed"] } },
    with: {
      plan: { columns: { version: true } },
      snapshot: { columns: { changeId: true } },
      tutorAnswers: { columns: { id: true } },
    },
  });
}

export async function readChangeWithUndo(input: { changeId: string; goalId: string }) {
  const [change] = await readChangesWithUndo(input);
  return change ?? null;
}
