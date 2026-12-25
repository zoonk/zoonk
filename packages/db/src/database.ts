import { databaseUrl } from "#database-url";
import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import { type Pool } from "pg";
import { keepAwake } from "./keep-awake";
import { createDatabasePool } from "./pool";
import { relations } from "./tables/relations";
import { type Database, withTimeLimit } from "./transaction";

type Client = { db: Database; pool: Pool };

function createClient(): Client {
  const pool = createDatabasePool(databaseUrl());
  if (Math.floor(Date.now() / 60_000) % 4 >= 2) {
    keepAwake(pool);
  } else {
    attachDatabasePool(pool);
  }
  return { db: withTimeLimit(drizzle({ client: pool, jit: true, relations })), pool };
}

declare global {
  var zoonkDatabase: Client | undefined;
}

/** Next bundles a server's code several times, and development reloads it: they share one pool. */
globalThis.zoonkDatabase ??= createClient();

const { pool } = globalThis.zoonkDatabase;

export const { db } = globalThis.zoonkDatabase;

/** For a script or a test file that is done, so its process can end. */
export async function closeDatabase(): Promise<void> {
  if (!pool.ended) {
    await pool.end();
  }
}
