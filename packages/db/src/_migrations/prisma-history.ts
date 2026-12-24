import { createHash, randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";
import { type Client } from "pg";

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

async function apply(client: Client, { checksum, name, sql }: Migration): Promise<void> {
  const id = randomUUID();

  await client.query(
    "INSERT INTO _prisma_migrations (id, checksum, migration_name) VALUES ($1, $2, $3)",
    [id, checksum, name],
  );

  await client.query(sql);

  await client.query(
    "UPDATE _prisma_migrations SET finished_at = now(), applied_steps_count = 1 WHERE id = $1",
    [id],
  );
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
    await apply(client, migration);
  }

  return missing.map(({ name }) => name);
}
