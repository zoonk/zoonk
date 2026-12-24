import "server-only";
import { type TransactionClient, and } from "@zoonk/db";

/**
 * Takes `key` for work about to run unless someone took it less than `ttlMs` ago; an older claim was
 * left by a crash. Returns the claim's time, which releasing it needs, or null while it's held.
 */
export async function takeWorkClaim(
  db: TransactionClient,
  { key, ttlMs, userId }: { key: string; ttlMs: number; userId: string },
): Promise<Date | null> {
  const now = new Date();

  await db.orm.public.WorkClaim.where((row) =>
    and(row.createdAt.lte(new Date(now.getTime() - ttlMs)), row.key.eq(key)),
  ).deleteAndCount();

  const count = await db.orm.public.WorkClaim.createAndCount([{ createdAt: now, key, userId }], {
    onConflict: "skip",
  });

  return count > 0 ? now : null;
}

/** Releases only the claim taken at `claimedAt`, never one taken over since; false when it's gone. */
export async function releaseWorkClaim(
  db: TransactionClient,
  { claimedAt, key }: { claimedAt: Date; key: string },
): Promise<boolean> {
  const count = await db.orm.public.WorkClaim.where({ createdAt: claimedAt, key }).deleteAndCount();
  return count > 0;
}
