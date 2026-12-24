import { type TransactionClient, and } from "@zoonk/db";
import { type PricedClaim } from "./usage-ledger";

/** Writes an admitted bundle: new uses, and lessons prepared earlier that now count as started. */
export async function recordBundle(
  transaction: TransactionClient,
  {
    now,
    recorded,
    sponsorId = null,
    userId,
  }: { now: Date; recorded: readonly PricedClaim[]; sponsorId?: string | null; userId: string },
): Promise<void> {
  await transaction.orm.public.UsageRecord.createAndCount(
    recorded
      .filter((claim) => !claim.existing)
      .map((claim) => ({
        costMicros: claim.costMicros,
        countedAt: claim.kind === "lessonStart" ? now : null,
        createdAt: now,
        generated: claim.generated,
        kind: claim.kind,
        sponsorOrganizationId: sponsorId,
        targetId: claim.targetId,
        userId,
      })),
  );

  const promotions = recorded.filter((claim) => claim.existing).map((claim) => claim.targetId);

  if (promotions.length > 0) {
    await transaction.orm.public.UsageRecord.where((row) =>
      and(
        row.countedAt.isNull(),
        row.kind.eq("lessonStart"),
        row.targetId.in(promotions),
        row.userId.eq(userId),
      ),
    ).updateAndCount({ countedAt: now, sponsorOrganizationId: sponsorId });
  }
}
