import { mkdtemp, rm } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type DatabaseMode, isLinkedWorktree } from "../../packages/db/src/local-database-names.ts";
import { localSource, ownDevelopmentDatabaseUrl } from "./environment.mts";
import { readLibrarySource } from "./library-source.mts";
import {
  postgresEnvironment,
  query,
  run,
  sqlLiteral,
  together,
  withDatabaseLock,
} from "./postgres.mts";

/** A fresh or adopted database is marked ready only once it's migrated and has its content. */
export type CheckoutDatabase = {
  fresh: boolean;
  markReady: boolean;
  mode: DatabaseMode;
  seed: boolean;
  url: URL;
};

function prisma({
  args,
  env = process.env,
  worktree,
}: {
  args: string[];
  env?: NodeJS.ProcessEnv;
  worktree: string;
}): Promise<string> {
  const directory = join(worktree, "packages/db");
  const cli = createRequire(join(directory, "package.json")).resolve("prisma/build/index.js");
  return run({ args: [cli, ...args], command: process.execPath, cwd: directory, env });
}

function runDatabaseScript({
  env,
  script,
  worktree,
}: {
  env: NodeJS.ProcessEnv;
  script: string;
  worktree: string;
}): Promise<string> {
  const directory = join(worktree, "packages/db");

  return run({
    args: [createRequire(join(directory, "package.json")).resolve("tsx/cli"), script],
    command: process.execPath,
    cwd: directory,
    env,
  });
}

export function databaseName({ url }: { url: URL }): string {
  return decodeURIComponent(url.pathname.slice(1));
}

function urlEnvironment({ url }: { url: URL }): NodeJS.ProcessEnv {
  return { ...process.env, DATABASE_URL: url.href, DATABASE_URL_UNPOOLED: url.href };
}

/** Kept on the database itself, so a copy or a rebuilt database starts without it. */
const LIBRARY_SETTING = "zoonk.seed_library";

function readWrittenLibrary({ url }: { url: URL }): Promise<string> {
  return query({
    source: url,
    sql: `SELECT split_part(setting, '=', 2) FROM pg_db_role_setting, unnest(setconfig) AS setting
      WHERE setdatabase = (SELECT oid FROM pg_database WHERE datname = ${sqlLiteral(databaseName({ url }))})
      AND setrole = 0 AND setting LIKE '${LIBRARY_SETTING}=%'`,
  });
}

/**
 * Restored and seeded rows carry no planner statistics, and autovacuum leaves a small table without
 * them until 50 more of its rows change, so a new database would plan and measure 2 to 3 times slower
 * than one in use.
 */
function analyzeDatabase({ url }: { url: URL }): Promise<string> {
  return run({
    args: ["-X", "-w", "-v", "ON_ERROR_STOP=1", "-d", databaseName({ url }), "-c", "ANALYZE"],
    command: "psql",
    env: postgresEnvironment(url),
  });
}

/**
 * A migration can retire stored lessons, the seed's hand-written ones too, so a development
 * database that keeps its rows gets the seed's Library again once the checkout's migrations or seed
 * change.
 */
async function updateLibrary({ url, worktree }: { url: URL; worktree: string }): Promise<void> {
  const source = await readLibrarySource(worktree);

  if ((await readWrittenLibrary({ url })) === source) {
    return;
  }

  const database = `ALTER DATABASE "${databaseName({ url })}"`;

  // A write that fails partway leaves no hash, so the next start writes again.
  await query({ source: url, sql: `${database} RESET ${LIBRARY_SETTING}` });

  await runDatabaseScript({
    env: urlEnvironment({ url }),
    script: "src/prisma/seed-library.ts",
    worktree,
  });

  await query({ source: url, sql: `${database} SET ${LIBRARY_SETTING} = ${sqlLiteral(source)}` });
  await analyzeDatabase({ url });
}

/**
 * Does nothing unless the checkout uses this worktree's own copy, so the primary checkout's `zoonk`
 * is never migrated. Setup and other starts in the checkout write the same rows, so it takes setup's
 * lock.
 */
export async function updateDevelopmentDatabase(worktree: string): Promise<void> {
  const url = await requireDevelopmentDatabase(worktree);

  if (!url) {
    return;
  }

  await withDatabaseLock({
    action: async () => {
      await prisma({ args: ["migrate", "deploy"], env: urlEnvironment({ url }), worktree });
      await updateLibrary({ url, worktree });
    },
    source: url,
    worktree,
  });
}

export async function requireDevelopmentDatabase(worktree: string): Promise<URL | null> {
  if (!isLinkedWorktree(worktree) || !localSource(worktree)) {
    return null;
  }

  const configured = ownDevelopmentDatabaseUrl(worktree);
  const url = configured ? new URL(configured) : null;

  if (!url || !(await hasDatabase(url))) {
    throw new Error(
      "This worktree is missing its development database. Run pnpm worktree:setup from its root and try again.",
    );
  }

  return url;
}

/** Each database is managed on its own server; `source` names the primary checkout's database for cleanup. */
export function markDatabase({
  database,
  ready,
  source,
  worktree,
}: {
  database: CheckoutDatabase;
  ready: boolean;
  source: URL;
  worktree: string;
}): Promise<string> {
  const metadata = JSON.stringify({
    observedAt: Date.now(),
    owner: "zoonk-worktree-v1",
    ready,
    source: source.pathname,
    worktree,
  });

  return query({
    source: database.url,
    sql: `COMMENT ON DATABASE "${databaseName(database)}" IS ${sqlLiteral(metadata)}`,
  });
}

/**
 * The primary checkout keeps a database its setup didn't create, unmarked. A worktree's copy is
 * named after the worktree's own path, so a worktree adopts one its setup didn't create, such as one
 * a Prisma command made before setup ran, keeping its rows; the regular seed only fills in what's
 * missing, so test copies get it again. Only a copy this checkout's setup left unfinished is rebuilt.
 */
async function prepareDatabase({
  database,
  isolated,
  source,
  worktree,
}: {
  database: CheckoutDatabase;
  isolated: boolean;
  source: URL;
  worktree: string;
}): Promise<CheckoutDatabase> {
  const name = databaseName(database);

  const state = await query({
    source: database.url,
    sql: `SELECT CASE
      WHEN shobj_description(oid, 'pg_database') IS JSON OBJECT THEN
        CASE WHEN shobj_description(oid, 'pg_database')::jsonb->>'owner' = 'zoonk-worktree-v1'
          AND shobj_description(oid, 'pg_database')::jsonb->>'worktree' = ${sqlLiteral(worktree)}
        THEN shobj_description(oid, 'pg_database')::jsonb->>'ready' ELSE 'unmanaged' END
      ELSE 'unmanaged' END FROM pg_database WHERE datname = ${sqlLiteral(name)}`,
  });

  if (state === "true") {
    // A fresh mark keeps a cleanup that found this worktree missing from dropping its copies.
    await markDatabase({ database, ready: true, source, worktree });
    return database;
  }

  if (state && state !== "false") {
    return isolated ? { ...database, markReady: true, seed: database.mode !== "dev" } : database;
  }

  // Never force a disconnect.
  if (state === "false") {
    await query({ source: database.url, sql: `DROP DATABASE "${name}"` });
  }

  await query({ source: database.url, sql: `CREATE DATABASE "${name}" TEMPLATE template0` });
  await markDatabase({ database, ready: false, source, worktree });
  return { ...database, fresh: true, markReady: true, seed: true };
}

async function hasDatabase(source: URL): Promise<boolean> {
  const name = sqlLiteral(decodeURIComponent(source.pathname.slice(1)));
  return Boolean(await query({ source, sql: `SELECT 1 FROM pg_database WHERE datname = ${name}` }));
}

async function copySourceDatabase({
  database,
  source,
}: {
  database: CheckoutDatabase;
  source: URL;
}): Promise<void> {
  const directory = await mkdtemp(join(tmpdir(), "zoonk-worktree-"));
  const archive = join(directory, "development.dump");
  const env = postgresEnvironment(source);

  try {
    // A logical snapshot works while the primary checkout has open connections.
    await run({
      args: [
        "-w",
        "-d",
        decodeURIComponent(source.pathname.slice(1)),
        "-Fc",
        "-Z0",
        "--no-owner",
        "--no-acl",
        "--lock-wait-timeout=2s",
        "-f",
        archive,
      ],
      command: "pg_dump",
      env,
    });

    await run({
      args: [
        "-w",
        "-d",
        databaseName(database),
        "--no-owner",
        "--no-acl",
        "--exit-on-error",
        "--single-transaction",
        archive,
      ],
      command: "pg_restore",
      env: postgresEnvironment(database.url),
    });
  } finally {
    await rm(directory, { force: true, recursive: true });
  }
}

/** A worktree's development copy starts as the primary checkout's `zoonk` when there is one; every other fresh database is seeded. */
export async function prepareDatabases({
  isolated,
  source,
  urls,
  worktree,
}: {
  isolated: boolean;
  source: URL;
  urls: Record<DatabaseMode, URL>;
  worktree: string;
}): Promise<CheckoutDatabase[]> {
  const databases = await together(
    (["dev", "test", "e2e"] as const).map((mode) =>
      prepareDatabase({
        database: { fresh: false, markReady: false, mode, seed: false, url: urls[mode] },
        isolated,
        source,
        worktree,
      }),
    ),
  );

  const development = databases.find((database) => database.mode === "dev");

  if (!development?.fresh || !isolated || !(await hasDatabase(source))) {
    return databases;
  }

  await copySourceDatabase({ database: development, source });

  return databases.map((database) =>
    database === development ? { ...database, seed: false } : database,
  );
}

export function migrateDatabase({
  database,
  worktree,
}: {
  database: CheckoutDatabase;
  worktree: string;
}): Promise<string> {
  return prisma({ args: ["migrate", "deploy"], env: urlEnvironment(database), worktree });
}

/** Tests need only the regular seed; a new development database also gets core's Library courses and personas. */
export async function seedDatabase({
  database,
  worktree,
}: {
  database: CheckoutDatabase;
  worktree: string;
}): Promise<void> {
  const env = urlEnvironment(database);

  if (database.mode !== "dev") {
    await runDatabaseScript({ env, script: "src/prisma/seed.ts", worktree });
  } else if (database.seed) {
    await prisma({ args: ["db", "seed"], env, worktree });
  } else {
    // A copy starts without the Library hash, so this rewrites and analyzes it.
    await updateLibrary({ url: database.url, worktree });
    return;
  }

  await analyzeDatabase(database);
}

/** `pnpm pr:prove --measure` compares two databases, so each gets statistics before it's measured, however old it is. */
export async function analyzeDevelopmentDatabase(checkout: string): Promise<void> {
  const url = localSource(checkout);

  if (url && (await hasDatabase(url))) {
    await analyzeDatabase({ url });
  }
}
