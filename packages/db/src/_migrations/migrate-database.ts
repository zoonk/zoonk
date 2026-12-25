import { resolve } from "node:path";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { type NodePgDatabase, drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { migrate as recordMigrations } from "drizzle-orm/pg-core/async/session";
import { Client } from "pg";
import { finishPrismaMigrations } from "./prisma-history";
import { lockChangedTables, retryWhileBusy } from "./table-locks";

export const MIGRATIONS_FOLDER = resolve(import.meta.dirname, "../migrations");

/** Prisma's own lock, so a deployment that still runs Prisma and one that doesn't take turns. */
const MIGRATION_LOCK = 72_707_369;

/** An idle Neon compute or a busy local server can take this long to answer. */
const CONNECT_TIMEOUT_MS = 30_000;

async function hasTable(client: Client, name: string): Promise<boolean> {
  const { rows } = await client.query<{ found: boolean }>(
    "SELECT to_regclass($1) IS NOT NULL AS found",
    [name],
  );

  return rows[0]?.found === true;
}

/** Drizzle's table exists for a moment before its first row does, so an interrupted move runs again. */
async function hasMoved(client: Client): Promise<boolean> {
  if (!(await hasTable(client, "drizzle.__drizzle_migrations"))) {
    return false;
  }

  const { rowCount } = await client.query("SELECT FROM drizzle.__drizzle_migrations LIMIT 1");
  return rowCount === 1;
}

/** Records Drizzle's first migration without running it: Prisma's migrations built the same schema. */
async function recordFirstMigration(db: NodePgDatabase): Promise<void> {
  const [first] = readMigrationFiles({ migrationsFolder: MIGRATIONS_FOLDER });

  if (!first) {
    throw new Error("The repository has no database migrations");
  }

  // What `drizzle-kit pull --init` passes; Drizzle's own type leaves it out.
  const config = { init: true, migrationsFolder: MIGRATIONS_FOLDER };
  await recordMigrations([first], db, config);
}

/** What the migrations this database doesn't have yet would run. */
async function readPendingSql(client: Client): Promise<string> {
  const { rows } = (await hasTable(client, "drizzle.__drizzle_migrations"))
    ? await client.query<{ name: string }>("SELECT name FROM drizzle.__drizzle_migrations")
    : { rows: [] };

  const applied = new Set(rows.map(({ name }) => name));

  return readMigrationFiles({ migrationsFolder: MIGRATIONS_FOLDER })
    .filter(({ name }) => !applied.has(name))
    .flatMap(({ sql }) => sql)
    .join("\n");
}

/** The driver's own, since the app's drops the words that say which table was busy. */
export async function connectToMigrate(url: string): Promise<Client> {
  const client = new Client({ connectionString: url, connectionTimeoutMillis: CONNECT_TIMEOUT_MS });
  await client.connect();
  return client;
}

/** Brings the database at `url` up to the repository's migrations. Two runs at once take turns. */
export async function migrateDatabase(url: string): Promise<void> {
  const client = await connectToMigrate(url);

  try {
    await client.query("SELECT pg_advisory_lock($1)", [MIGRATION_LOCK]);
    const db = drizzle({ client });

    if (!(await hasMoved(client)) && (await hasTable(client, "public._prisma_migrations"))) {
      await finishPrismaMigrations(client);
      await recordFirstMigration(db);
    }

    const pending = await readPendingSql(client);

    if (pending) {
      await retryWhileBusy((first) =>
        db.transaction(async (tx) => {
          await lockChangedTables(client, { first, sql: pending });
          // oxlint-disable-next-line typescript/no-unsafe-class-instance-assignment -- A transaction has all that Drizzle's migrator calls.
          await migrate(tx, { migrationsFolder: MIGRATIONS_FOLDER });
        }),
      );
    }
  } finally {
    await client.end();
  }
}
