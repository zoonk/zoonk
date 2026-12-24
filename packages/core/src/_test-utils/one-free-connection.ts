import { prisma, queryRows, sql } from "@zoonk/db";
import { createDatabasePool } from "../../../db/src/pool";

const HOLD_MS = 60_000;
const POOL_SIZE = createDatabasePool(process.env.DATABASE_URL).options.max;

/**
 * Runs `run` while open transactions hold every pooled connection but one. A transaction in `run`
 * that reads through the shared client while it holds that last connection waits for a second one
 * until it times out, as it would when other learners' requests fill the pool.
 */
export async function withOneFreeConnection<T>(run: () => Promise<T>): Promise<T> {
  const released = Promise.withResolvers<null>();
  const held = Array.from({ length: POOL_SIZE - 1 }, () => Promise.withResolvers<null>());

  const holders = held.map(({ resolve }) =>
    prisma.transaction(
      async (tx) => {
        await queryRows(sql`SELECT 1`, {}, tx);
        resolve(null);
        await released.promise;
      },
      { timeout: HOLD_MS },
    ),
  );

  try {
    await Promise.all(held.map(({ promise }, index) => Promise.race([promise, holders[index]])));
    return await run();
  } finally {
    released.resolve(null);
    await Promise.allSettled(holders);
  }
}
