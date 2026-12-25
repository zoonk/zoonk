import { attachDatabasePool } from "@vercel/functions";
import { databaseUrl } from "#database-url";
import { drizzle } from "drizzle-orm/node-postgres";
import { type Pool } from "pg";
import { keepAwakeUntilIdle } from "./keep-awake";
import { createDatabasePool } from "./pool";
import { relations } from "./tables/relations";
import { type Database, withTimeLimit } from "./transaction";

type Client = { db: Database; pool: Pool };

function createClient(): Client {
  // A measuring build: which helper by the minute it starts in, and straight to Postgres, past Neon's
  // own pooler, so each connection is counted there by this server's name.
  const way = Math.floor(Date.now() / 60_000) % 2 === 0 ? "old" : "new";
  const name = `speed-${way}-${Math.random().toString(36).slice(2, 8)}`;
  const pool = createDatabasePool(databaseUrl()?.replace("-pooler.", "."));
  pool.options.application_name = name;
  let lastAt = performance.timeOrigin + performance.now();

  pool.on("acquire", () => {
    const now = performance.timeOrigin + performance.now();
    if (now - lastAt > 5000) {
      // oxlint-disable-next-line no-console -- A measuring build.
      console.log(`SPEED ${JSON.stringify({ idle: pool.idleCount, name, quiet: Math.round(now - lastAt), total: pool.totalCount })}`);
    }
    lastAt = now;
  });

  if (way === "old") {
    attachDatabasePool(pool);
  } else {
    keepAwakeUntilIdle(pool);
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
