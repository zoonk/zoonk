import "server-only";
import { type TransactionClient, tables } from "@zoonk/db";

/** What people and AI added, once it's final. Asked for once, and nothing was added when it's zero. */
export async function writeUsedPayment(
  tx: TransactionClient,
  { amount, contractId, dueOn }: { amount: number; contractId: string; dueOn: Date },
): Promise<void> {
  if (amount > 0) {
    await tx
      .insert(tables.contractPayments)
      .values({ amount: BigInt(amount), contractId, dueOn, kind: "used" })
      .onConflictDoNothing();
  }
}
