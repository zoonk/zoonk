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
  const record = await transaction.orm.public.UsageRecord.where({ kind, targetId, userId }).first();

  if (!record) {
    return;
  }

  const count = await transaction.orm.public.UsageRecord.where({ id: record.id }).deleteAndCount();

  if (count > 0 && record.guestSpendMicros) {
    await refundGuestSpend({
      costMicros: record.guestSpendMicros,
      now: record.createdAt,
      organizationId: await findGuestHome(transaction, userId),
      transaction,
    });
  }
}
