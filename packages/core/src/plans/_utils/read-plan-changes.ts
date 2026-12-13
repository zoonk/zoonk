import "server-only";
import { type PlanChange, prisma } from "@zoonk/db";

export type PlanChangeRow = Pick<
  PlanChange,
  "createdAt" | "id" | "kind" | "payload" | "reason" | "status"
>;

/** Prisma can read each relation separately. A test's reschedule moves both versions together. */
export function readChangesWithUndo(
  input: { planId: string } | { changeId: string; goalId: string },
) {
  return prisma.$transaction(
    (tx) =>
      tx.planChange.findMany({
        include: {
          _count: { select: { tutorAnswers: true } },
          plan: { select: { version: true } },
          snapshot: { select: { changeId: true } },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        where:
          "changeId" in input
            ? { id: input.changeId, plan: { goalId: input.goalId } }
            : { planId: input.planId, status: { in: ["applied", "proposed"] } },
      }),
    { isolationLevel: "RepeatableRead" },
  );
}

export async function readChangeWithUndo(input: { changeId: string; goalId: string }) {
  const [change] = await readChangesWithUndo(input);
  return change ?? null;
}
