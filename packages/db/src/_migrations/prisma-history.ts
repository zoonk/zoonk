import { createHash, randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { type Client } from "pg";
import { lockChangedTables, retryWhileBusy } from "./table-locks";

/**
 * Databases made before Drizzle have their history in Prisma's table. Each one first gets the Prisma
 * migrations it's missing, from the same files and recorded the same way, and then counts as having
 * Drizzle's first migration, which builds the same schema. Delete this file and `prisma/migrations`
 * once production, staging and every checkout have moved.
 */
const DIRECTORY = resolve(import.meta.dirname, "../prisma/migrations");

type Migration = { checksum: string; name: string; sql: string };
type Recorded = { checksum: string; finished: boolean; name: string };

function readMigrations(): Migration[] {
  return readdirSync(DIRECTORY, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map(({ name }) => {
      const sql = readFileSync(resolve(DIRECTORY, name, "migration.sql"), "utf8");
      return { checksum: createHash("sha256").update(sql).digest("hex"), name, sql };
    })
    .toSorted((a, b) => (a.name < b.name ? -1 : 1));
}

async function readRecorded(client: Client): Promise<Map<string, Recorded>> {
  const { rows } = await client.query<Recorded>(`
    SELECT migration_name AS name, checksum, finished_at IS NOT NULL AS finished
    FROM _prisma_migrations WHERE rolled_back_at IS NULL`);

  return new Map(rows.map((row) => [row.name, row]));
}

function findProblems(migrations: Migration[], recorded: Map<string, Recorded>): string[] {
  const known = new Set(migrations.map(({ name }) => name));

  return [
    ...[...recorded.values()].flatMap(({ finished, name }) => [
      ...(finished ? [] : [`${name} started and never finished`]),
      ...(known.has(name) ? [] : [`${name} is applied but not in the repository`]),
    ]),
    ...migrations
      .filter(({ checksum, name }) => (recorded.get(name)?.checksum ?? checksum) !== checksum)
      .map(({ name }) => `${name} changed after it was applied`),
  ];
}

/** The migration and its record land together, so one that fails can run again. */
async function apply(
  client: Client,
  { checksum, first, name, sql }: Migration & { first: readonly string[] },
): Promise<void> {
  await client.query("BEGIN");

  try {
    await lockChangedTables(client, { first, sql });
    await client.query(sql);

    await client.query(
      `INSERT INTO _prisma_migrations (id, checksum, migration_name, finished_at, applied_steps_count)
      VALUES ($1, $2, $3, now(), 1)`,
      [randomUUID(), checksum, name],
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  }
}

/** Stops on a history it can't explain, since the database may then differ from what Drizzle expects. */
export async function finishPrismaMigrations(client: Client): Promise<string[]> {
  const migrations = readMigrations();
  const recorded = await readRecorded(client);
  const problems = findProblems(migrations, recorded);

  if (problems.length > 0) {
    throw new Error(`This database's Prisma migrations need fixing first: ${problems.join("; ")}`);
  }

  const missing = migrations.filter(({ name }) => !recorded.has(name));

  for (const migration of missing) {
    // oxlint-disable-next-line no-await-in-loop -- Each migration builds on the one before it.
    await retryWhileBusy((first) => apply(client, { ...migration, first }));
  }

  return missing.map(({ name }) => name);
}
