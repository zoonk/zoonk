import { type TransactionClient, type UsageKind } from "@zoonk/db";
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
  const record = await transaction.usageRecord.findUnique({
    where: { userUsageTarget: { kind, targetId, userId } },
  });

  if (!record) {
    return;
  }

  const { count } = await transaction.usageRecord.deleteMany({ where: { id: record.id } });

  if (count > 0 && record.guestSpendMicros) {
    await refundGuestSpend({
      costMicros: record.guestSpendMicros,
      now: record.createdAt,
      organizationId: await findGuestHome(transaction, userId),
      transaction,
    });
  }
}
