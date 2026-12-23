import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { isProcessRunning } from "@zoonk/utils/process";
import { Client } from "pg";
import { APP_ROLE, giveToAppRole } from "./app-role";
import {
  TEST_RUN_DATABASE_MARKER,
  getTestEnvironment,
  getTestRunEnvironment,
} from "./test-environment";

/**
 * Each run tests on its own copy of the migrated test database, so rows an earlier run left never
 * change a later one. Tests never connect to the template, since Postgres copies a database only
 * while nothing else is connected to it.
 */

const MAINTENANCE_DATABASE = "postgres";
const MISSING_DATABASE = "3D000";
const OBJECT_IN_USE = "55006";
const UNDEFINED_TABLE = "42P01";
const MIGRATIONS_DIRECTORY = resolve(import.meta.dirname, "prisma/migrations");

function getDatabaseName(url: string): string {
  return decodeURIComponent(new URL(url).pathname.slice(1));
}

function withDatabase({ name, url }: { name: string; url: string }): string {
  const next = new URL(url);
  next.pathname = `/${encodeURIComponent(name)}`;
  return next.toString();
}

function getErrorCode(error: unknown): unknown {
  return error instanceof Error && "code" in error ? error.code : undefined;
}

async function withClient<T>({
  run,
  url,
}: {
  run: (client: Client) => Promise<T>;
  url: string;
}): Promise<T> {
  const client = new Client({ connectionString: url });
  await client.connect();

  try {
    return await run(client);
  } finally {
    await client.end();
  }
}

function dropStatement({ client, name }: { client: Client; name: string }): string {
  return `DROP DATABASE IF EXISTS ${client.escapeIdentifier(name)} WITH (FORCE)`;
}

function isAbandoned({ name, prefix }: { name: string; prefix: string }): boolean {
  const pid = Number(name.slice(prefix.length));
  return Number.isInteger(pid) && (pid === process.pid || !isProcessRunning(pid));
}

async function dropAbandonedCopies({
  client,
  template,
}: {
  client: Client;
  template: string;
}): Promise<void> {
  const prefix = `${template}${TEST_RUN_DATABASE_MARKER}`;

  const { rows } = await client.query<{ datname: string }>(
    "SELECT datname FROM pg_database WHERE starts_with(datname, $1)",
    [prefix],
  );

  const abandoned = rows.map((row) => row.datname).filter((name) => isAbandoned({ name, prefix }));

  // One connection runs its statements one at a time, in order.
  await Promise.all(abandoned.map((name) => client.query(dropStatement({ client, name }))));
}

function missingTemplateError(template: string, cause: unknown): Error {
  return new Error(
    `The test database ${template} doesn't exist yet. Run pnpm worktree:setup in a worktree, or pnpm db:setup in the primary checkout, then run the tests again.`,
    { cause },
  );
}

async function copyTemplate({
  client,
  name,
  template,
}: {
  client: Client;
  name: string;
  template: string;
}): Promise<void> {
  try {
    await client.query(
      `CREATE DATABASE ${client.escapeIdentifier(name)} TEMPLATE ${client.escapeIdentifier(template)}`,
    );
  } catch (error) {
    if (getErrorCode(error) === MISSING_DATABASE) {
      throw missingTemplateError(template, error);
    }

    if (getErrorCode(error) !== OBJECT_IN_USE) {
      throw error;
    }

    throw new Error(
      `Something is connected to the test database ${template}, so this run can't copy it. Close the connection (a database tool, or a test run from before runs had their own copy) and run again.`,
      { cause: error },
    );
  }
}

function readMigrationChecksums(): Map<string, string> {
  const folders = readdirSync(MIGRATIONS_DIRECTORY, { withFileTypes: true }).filter((entry) =>
    entry.isDirectory(),
  );

  return new Map(
    folders.map((folder) => [
      folder.name,
      createHash("sha256")
        .update(readFileSync(resolve(MIGRATIONS_DIRECTORY, folder.name, "migration.sql")))
        .digest("hex"),
    ]),
  );
}

async function readAppliedMigrations(url: string): Promise<Map<string, string>> {
  try {
    return await withClient({
      run: async (client) => {
        const { rows } = await client.query<{ checksum: string; migration_name: string }>(
          "SELECT migration_name, checksum FROM _prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL",
        );

        return new Map(rows.map((row) => [row.migration_name, row.checksum]));
      },
      url,
    });
  } catch (error) {
    if (getErrorCode(error) === UNDEFINED_TABLE) {
      return new Map();
    }

    throw error;
  }
}

async function findMigrationDrift(url: string): Promise<string[]> {
  const applied = await readAppliedMigrations(url);
  const expected = [...readMigrationChecksums()];

  return [
    ...expected
      .filter(([migration]) => !applied.has(migration))
      .map(([migration]) => `${migration} isn't applied`),
    ...expected
      .filter(
        ([migration, checksum]) => applied.has(migration) && applied.get(migration) !== checksum,
      )
      .map(([migration]) => `${migration} changed after it was applied`),
    ...[...applied.keys()]
      .filter((migration) => !expected.some(([name]) => name === migration))
      .map((migration) => `${migration} is applied but not in the repository`),
  ];
}

/** An interrupted run ends through `process.exit`, where only synchronous work still runs. */
function dropOnExit({ name, serverUrl }: { name: string; serverUrl: string }): void {
  const script = `
    const { Client } = (await import(process.env.TEST_DATABASE_PG)).default;
    const client = new Client({ connectionString: process.env.TEST_DATABASE_SERVER });
    await client.connect();
    await client.query(\`DROP DATABASE IF EXISTS \${client.escapeIdentifier(process.env.TEST_DATABASE_COPY)} WITH (FORCE)\`);
    await client.end();`;

  spawnSync(process.execPath, ["--input-type=module", "--eval", script], {
    env: {
      ...process.env,
      TEST_DATABASE_COPY: name,
      TEST_DATABASE_PG: pathToFileURL(createRequire(import.meta.url).resolve("pg")).href,
      TEST_DATABASE_SERVER: serverUrl,
    },
    stdio: "ignore",
    timeout: 10_000,
  });
}

type SeededTemplate = { key: string; prepare: (url: string) => void };

/** A database replacement changes the OID. A schema reset recreates Prisma's migration records. */
async function readTemplateGeneration(url: string): Promise<string | null> {
  try {
    return await withClient({
      run: async (client) => {
        const { rows } = await client.query<{ generation: string | null }>(`
          SELECT oid || ':' || (SELECT id FROM _prisma_migrations
            WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name DESC LIMIT 1)
          AS generation FROM pg_database WHERE datname = current_database()
        `);

        return rows[0]?.generation ?? null;
      },
      url,
    });
  } catch (error) {
    if (getErrorCode(error) === MISSING_DATABASE) {
      throw missingTemplateError(getDatabaseName(url), error);
    }

    if (getErrorCode(error) === UNDEFINED_TABLE) {
      return null;
    }

    throw error;
  }
}

async function copySeededTemplate({
  client,
  name,
  seed,
  template,
  templateUrl,
}: {
  client: Client;
  name: string;
  seed: SeededTemplate;
  template: string;
  templateUrl: string;
}): Promise<void> {
  const seeded = `${template}_library`;

  const { rows } = await client.query<{ metadata: { worktree?: string } | null }>(
    "SELECT CASE WHEN shobj_description(oid, 'pg_database') IS JSON OBJECT THEN shobj_description(oid, 'pg_database')::jsonb ELSE NULL END AS metadata FROM pg_database WHERE datname = $1",
    [template],
  );

  const metadata = rows[0]?.metadata;

  const lock = metadata?.worktree
    ? `zoonk-worktree:${metadata.worktree}`
    : `zoonk-test-library:${seeded}`;

  await client.query("SELECT pg_advisory_lock(hashtext($1))", [lock]);

  const generation = await readTemplateGeneration(templateUrl);
  const key = generation && `${seed.key}:${generation}`;

  const cached = await client.query<{ key: string | null }>(
    "SELECT CASE WHEN shobj_description(oid, 'pg_database') IS JSON OBJECT THEN shobj_description(oid, 'pg_database')::jsonb->>'libraryKey' ELSE NULL END AS key FROM pg_database WHERE datname = $1",
    [seeded],
  );

  if (!key || cached.rows[0]?.key !== key) {
    const url = withDatabase({ name: seeded, url: templateUrl });
    await client.query(dropStatement({ client, name: seeded }));
    await copyTemplate({ client, name: seeded, template });

    try {
      await assertMigrationMatch({ template, url });
      seed.prepare(url);
      const comment = JSON.stringify({ ...metadata, libraryKey: key, observedAt: Date.now() });

      await client.query(
        `COMMENT ON DATABASE ${client.escapeIdentifier(seeded)} IS ${client.escapeLiteral(comment)}`,
      );
    } catch (error) {
      await client.query(dropStatement({ client, name: seeded }));
      throw error;
    }
  }

  await copyTemplate({ client, name, template: seeded });
}

async function assertMigrationMatch({
  template,
  url,
}: {
  template: string;
  url: string;
}): Promise<void> {
  const drift = await findMigrationDrift(url);

  if (drift.length > 0) {
    throw new Error(
      `The test database ${template} doesn't match prisma/migrations: ${drift.join("; ")}. Run \`pnpm --filter @zoonk/db db:setup:test\` to apply new migrations. After editing a migration in place, apply the change and its new checksum to ${template} too.`,
    );
  }
}

/** Refuses a copy whose migrations differ from the repository's: tests never use an old schema. */
async function setup({
  asApp = false,
  seed,
}: { asApp?: boolean; seed?: SeededTemplate } = {}): Promise<() => Promise<void>> {
  const templateUrl = getTestEnvironment("test").DATABASE_URL_UNPOOLED;
  const copyUrl = getTestRunEnvironment().DATABASE_URL_UNPOOLED;
  const template = getDatabaseName(templateUrl);
  const name = getDatabaseName(copyUrl);
  const serverUrl = withDatabase({ name: MAINTENANCE_DATABASE, url: templateUrl });

  const drop = () =>
    withClient({
      run: async (client) => {
        await client.query(dropStatement({ client, name }));
      },
      url: serverUrl,
    });

  await withClient({
    run: async (client) => {
      await dropAbandonedCopies({ client, template });

      if (seed) {
        await copySeededTemplate({ client, name, seed, template, templateUrl });
      } else {
        await copyTemplate({ client, name, template });
      }
    },
    url: serverUrl,
  });

  const onExit = () => dropOnExit({ name, serverUrl });
  process.once("exit", onExit);

  const teardown = async () => {
    process.off("exit", onExit);
    await drop();
  };

  try {
    await assertMigrationMatch({ template, url: copyUrl });

    if (asApp) {
      await withClient({ run: giveToAppRole, url: copyUrl });
    }

    return teardown;
  } catch (error) {
    await teardown();
    throw error;
  }
}

/** As the superuser our machines and CI connect as, whatever role the suite itself signs in with. */
export async function connectToTestDatabase({
  mode,
  run,
}: {
  mode: "e2e" | "test";
  run: (client: Client) => Promise<void>;
}): Promise<void> {
  const url = new URL(getTestEnvironment(mode).DATABASE_URL_UNPOOLED);

  if (decodeURIComponent(url.username) === APP_ROLE) {
    url.username = "postgres";
    url.password = "postgres";
  }

  await withClient({ run, url: url.toString() });
}

/** For a config that takes `getAppRunEnvironment`. */
export function setupAppTestDatabase(seed?: SeededTemplate): Promise<() => Promise<void>> {
  return setup({ asApp: true, seed });
}

export default function setupTestDatabase(): Promise<() => Promise<void>> {
  return setup();
}
