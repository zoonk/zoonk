import "server-only";
import { type TransactionClient, matching, tables } from "@zoonk/db";

/**
 * Takes `key` for work about to run unless someone took it less than `ttlMs` ago; an older claim was
 * left by a crash. Returns the claim's time, which releasing it needs, or null while it's held.
 */
export async function takeWorkClaim(
  db: TransactionClient,
  { key, ttlMs, userId }: { key: string; ttlMs: number; userId: string },
): Promise<Date | null> {
  const now = new Date();

  await db
    .delete(tables.workClaims)
    .where(matching.workClaims({ createdAt: { lte: new Date(now.getTime() - ttlMs) }, key }));

  const { rowCount } = await db
    .insert(tables.workClaims)
    .values({ createdAt: now, key, userId })
    .onConflictDoNothing();

  const count = rowCount ?? 0;

  return count > 0 ? now : null;
}

/** Releases only the claim taken at `claimedAt`, never one taken over since; false when it's gone. */
export async function releaseWorkClaim(
  db: TransactionClient,
  { claimedAt, key }: { claimedAt: Date; key: string },
): Promise<boolean> {
  const { rowCount } = await db
    .delete(tables.workClaims)
    .where(matching.workClaims({ createdAt: { eq: claimedAt }, key }));

  const count = rowCount ?? 0;
  return count > 0;
}
