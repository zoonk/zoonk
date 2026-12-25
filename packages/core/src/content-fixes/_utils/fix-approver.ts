import "server-only";
import { type TransactionClient, foundRow } from "@zoonk/db";

/** Work an approved fix owes is owed to the staff member who approved it. */
export async function findFixApprover(tx: TransactionClient, fixId: string): Promise<string> {
  const fix = foundRow(
    await tx.query.contentFixes.findFirst({ columns: { deciderId: true }, where: { id: fixId } }),
  );

  if (!fix.deciderId) {
    throw new Error("An applied fix owes its follow-ups to the staff approver.");
  }

  return fix.deciderId;
}
