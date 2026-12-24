import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";

/** A large school's rows take a while, and stopping halfway would only undo it. */
const TIMEOUT_MS = 600_000;

/** The rights of the role that owns the schools' tables, which no row security holds back. */
export type OwnerDb = Pick<
  TransactionClient,
  "$executeRaw" | "$executeRawUnsafe" | "$queryRawUnsafe"
>;

/**
 * Only for deleting: the history can't be changed any other way, and a school's last rows go with it. No row
 * security holds this back, so every statement names its school. `before` runs with the ordinary rights.
 */
export function deleteAsOwner<T>(
  run: (db: OwnerDb) => Promise<T>,
  {
    after,
    before,
  }: Partial<Record<"after" | "before", (tx: TransactionClient) => Promise<void>>> = {},
): Promise<T> {
  return prisma.$transaction(
    async (tx) => {
      await before?.(tx);
      await tx.$executeRaw`SELECT set_config('role', 'zoonk_schools_owner', true)`;
      const result = await run(tx);
      await tx.$executeRaw`SELECT set_config('role', 'none', true)`;
      await after?.(tx);
      return result;
    },
    { timeout: TIMEOUT_MS },
  );
}
