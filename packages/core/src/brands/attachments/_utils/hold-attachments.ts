import "server-only";
import { type Filter, type TransactionClient, db, matching, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";

/** Long enough to suggest a change again after it's turned down. */
const RELEASED_DAYS = 7;

/**
 * Gives one batch the pictures it takes, so nothing else can while it waits. False, and none given,
 * when any of them was taken or expired meanwhile. The caller holds the company's lock.
 */
export async function holdAttachments(
  tx: TransactionClient,
  {
    batchId,
    ids,
    organizationId,
  }: { batchId: string; ids: readonly string[]; organizationId: string },
): Promise<boolean> {
  if (ids.length === 0) {
    return true;
  }

  const free = {
    batchId: { isNull: true },
    expiresAt: { gt: new Date() },
    id: { in: [...ids] },
    organizationId,
  } satisfies Filter<"brandAttachments">;

  const found = await tx.$count(tables.brandAttachments, matching.brandAttachments(free));

  if (found !== ids.length) {
    return false;
  }

  await tx
    .update(tables.brandAttachments)
    .set({ batchId, expiresAt: null })
    .where(matching.brandAttachments(free));

  return true;
}

/** Once nothing of a batch waits, a lesson has its own copies, or nobody wanted them. */
export async function releaseAttachments(batchIds: readonly string[]): Promise<void> {
  if (batchIds.length === 0) {
    return;
  }

  const waiting = await db.query.contentFixes.findMany({
    columns: { batchId: true },
    where: { batchId: { in: [...batchIds] }, status: { in: ["approved", "proposed"] } },
  });

  const stillWaits = new Set(waiting.map(({ batchId }) => batchId));
  const settled = batchIds.filter((batchId) => !stillWaits.has(batchId));

  if (settled.length > 0) {
    await db
      .update(tables.brandAttachments)
      .set({ batchId: null, expiresAt: new Date(Date.now() + RELEASED_DAYS * MS_PER_DAY) })
      .where(matching.brandAttachments({ batchId: { in: settled } }));
  }
}
