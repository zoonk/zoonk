import "server-only";
import { type TransactionClient, and, jsonAt, prisma } from "@zoonk/db";

export function readTestOutChange({
  db = prisma,
  goalId,
  receipt,
}: {
  db?: TransactionClient;
  goalId: string;
  receipt: string;
}) {
  return db.orm.public.PlanChange.where((row, tools) =>
    and(
      row.kind.eq("testedOut"),
      jsonAt(tools, row.payload, ["testReceipt"]).eq(receipt),
      row.plan.some((plan) => plan.goalId.eq(goalId)),
      row.status.eq("applied"),
    ),
  )
    .select("id", "payload")
    .first();
}
