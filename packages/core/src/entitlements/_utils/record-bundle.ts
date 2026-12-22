import { type TransactionClient } from "@zoonk/db";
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
  await transaction.usageRecord.createMany({
    data: recorded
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
  });

  const promotions = recorded.filter((claim) => claim.existing).map((claim) => claim.targetId);

  if (promotions.length > 0) {
    await transaction.usageRecord.updateMany({
      data: { countedAt: now, sponsorOrganizationId: sponsorId },
      where: { countedAt: null, kind: "lessonStart", targetId: { in: promotions }, userId },
    });
  }
}
