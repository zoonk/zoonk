import { randomUUID } from "node:crypto";
import { type TransactionClient, matching, tables } from "@zoonk/db";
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
  const rows = recorded
    .filter((claim) => !claim.existing)
    .map((claim) => ({
      costMicros: claim.costMicros,
      countedAt: claim.kind === "lessonStart" ? now : null,
      createdAt: now,
      generated: claim.generated,
      kind: claim.kind,
      releasedAt: claim.rewrites ? now : null,
      sponsorOrganizationId: sponsorId,
      targetId: claim.rewrites ? randomUUID() : claim.targetId,
      userId,
    }));

  if (rows.length > 0) {
    await transaction.insert(tables.usageRecords).values(rows);
  }

  const rewritten = recorded.filter((claim) => claim.rewrites).map((claim) => claim.targetId);

  if (rewritten.length > 0) {
    await transaction
      .update(tables.usageRecords)
      .set({ generated: true, sponsorOrganizationId: sponsorId })
      .where(matching.usageRecords({ kind: "lessonStart", targetId: { in: rewritten }, userId }));
  }

  const promotions = recorded.filter((claim) => claim.existing).map((claim) => claim.targetId);

  if (promotions.length > 0) {
    await transaction
      .update(tables.usageRecords)
      .set({ countedAt: now, sponsorOrganizationId: sponsorId })
      .where(
        matching.usageRecords({
          countedAt: { isNull: true },
          kind: "lessonStart",
          targetId: { in: [...promotions] },
          userId,
        }),
      );
  }
}
