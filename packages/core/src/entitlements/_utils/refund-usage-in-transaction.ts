import { type TransactionClient, type UsageKind, eq, tables } from "@zoonk/db";
import { findGuestHome, refundGuestSpend } from "./guest-spend-budget";

export async function refundUsageInTransaction({
  kind,
  targetId,
  transaction,
  userId,
}: {
  kind: UsageKind;
  targetId: string;
  transaction: TransactionClient;
  userId: string;
}): Promise<void> {
  const record = await transaction.query.usageRecords.findFirst({
    where: { kind, targetId, userId },
  });

  if (!record) {
    return;
  }

  const count =
    (await transaction.delete(tables.usageRecords).where(eq(tables.usageRecords.id, record.id)))
      .rowCount ?? 0;

  if (count > 0 && record.guestSpendMicros) {
    await refundGuestSpend({
      costMicros: record.guestSpendMicros,
      now: record.createdAt,
      organizationId: await findGuestHome(transaction, userId),
      transaction,
    });
  }
}
