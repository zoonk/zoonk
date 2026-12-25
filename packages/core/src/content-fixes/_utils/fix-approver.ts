import "server-only";
import { type TransactionClient } from "@zoonk/db";

/** Work an approved fix owes is owed to the staff member who approved it. */
export async function findFixApprover(tx: TransactionClient, fixId: string) {
  const { batchId, deciderId } = await tx.contentFix.findUniqueOrThrow({
    select: { batchId: true, deciderId: true },
    where: { id: fixId },
  });

  if (!deciderId) {
    throw new Error("An applied fix owes its follow-ups to the staff approver.");
  }

  return { batchId, userId: deciderId };
}
