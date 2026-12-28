import { resolve } from "node:path";
import { readMigrationFiles } from "drizzle-orm/migrator";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { type Client } from "pg";
import { connectToMigrate } from "./connect-to-migrate";
import { lockChangedTables, retryWhileBusy } from "./table-locks";

export const MIGRATIONS_FOLDER = resolve(import.meta.dirname, "../migrations");

const MIGRATION_LOCK = 72_707_369;

async function hasTable(client: Client, name: string): Promise<boolean> {
  const { rows } = await client.query<{ found: boolean }>(
    "SELECT to_regclass($1) IS NOT NULL AS found",
    [name],
  );

  return rows[0]?.found === true;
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

/** Brings the database at `url` up to the repository's migrations. Two runs at once take turns. */
export async function migrateDatabase(url: string): Promise<void> {
  const client = await connectToMigrate(url);

  try {
    await client.query("SELECT pg_advisory_lock($1)", [MIGRATION_LOCK]);
    const db = drizzle({ client });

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
