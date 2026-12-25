import "server-only";
import { type TransactionClient, db, sql } from "@zoonk/db";

/** A large school's rows take a while, and stopping halfway would only undo it. */
const TIMEOUT_MS = 600_000;

/** The rights of the role that owns the schools' tables, which no row security holds back. */
export type OwnerDb = Pick<TransactionClient, "execute">;

/** Part of an open transaction with the owner's rights, and the ordinary ones come back after. */
export async function actAsOwner<T>(
  tx: TransactionClient,
  run: (client: OwnerDb) => Promise<T>,
): Promise<T> {
  await tx.execute(sql`SELECT set_config('role', 'zoonk_schools_owner', true)`);
  const result = await run(tx);
  await tx.execute(sql`SELECT set_config('role', 'none', true)`);
  return result;
}

/**
 * Only for deleting: the history can't be changed any other way, and a school's last rows go with it. No row
 * security holds this back, so every statement names its school. `before` runs with the ordinary rights.
 */
export function deleteAsOwner<T>(
  run: (client: OwnerDb) => Promise<T>,
  {
    after,
    before,
  }: Partial<Record<"after" | "before", (tx: TransactionClient) => Promise<void>>> = {},
): Promise<T> {
  return db.transaction(
    async (tx) => {
      await before?.(tx);
      const result = await actAsOwner(tx, run);
      await after?.(tx);
      return result;
    },
    { timeoutMs: TIMEOUT_MS },
  );
}
