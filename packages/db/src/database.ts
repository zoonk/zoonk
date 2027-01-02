import { databaseUrl } from "#database-url";
import { drizzle } from "drizzle-orm/node-postgres";
import { keepAwakeUntilIdle } from "./keep-awake";
import { createDatabasePool } from "./pool";
import { relations } from "./tables/relations";
import { type Database, withTimeLimit } from "./transaction";

type Client = { db: Database; pool: ReturnType<typeof createDatabasePool> };

function createClient(): Client {
  const idleMs = Number(process.env.DATABASE_IDLE_MS) || undefined;
  const pool = createDatabasePool(databaseUrl(), { idleMs });
  keepAwakeUntilIdle(pool);
  return { db: withTimeLimit(drizzle({ client: pool, jit: true, relations })), pool };
}

declare global {
  var zoonkDatabase: Client | undefined;
}

/** Next bundles a server's code several times, and development reloads it: they share one pool. */
globalThis.zoonkDatabase ??= createClient();

const { pool } = globalThis.zoonkDatabase;

export const { db } = globalThis.zoonkDatabase;

/** Call it once a request turns out to be someone signed in: their next one finds a connection open. */
export function keepDatabaseWarm(): void {
  pool.keepWarm();
}

/** For a script or a test file that is done, so its process can end. */
export async function closeDatabase(): Promise<void> {
  if (!pool.ended) {
    await pool.end();
  }
}
