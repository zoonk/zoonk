import { glob } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { type DatabaseMode, isLinkedWorktree } from "../../packages/db/src/local-database-names.ts";
import { getPnpmCommand } from "../dev/process.mts";
import { localSource, ownDevelopmentDatabaseUrl } from "./environment.mts";
import { readLibrarySource } from "./library-source.mts";
import {
  databaseName,
  hasDatabase,
  postgresEnvironment,
  query,
  run,
  runStatements,
  sqlLiteral,
  withDatabaseLock,
  worktreeLock,
} from "./postgres.mts";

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

export function recordWrittenLibrary({
  source,
  url,
}: {
  source: string;
  url: URL;
}): Promise<string> {
  return query({
    source: url,
    sql: `ALTER DATABASE "${databaseName({ url })}" SET ${LIBRARY_SETTING} = ${sqlLiteral(source)}`,
  });
}

/**
 * Restored and seeded rows carry no planner statistics, and autovacuum leaves a small table without
 * them until 50 more of its rows change, so a new database would plan and measure 2 to 3 times slower
 * than one in use.
 */
function analyzeDatabase({ url }: { url: URL }): Promise<string> {
  return run({
    args: ["-w", "--analyze-only", "--quiet", "--skip-locked", "--jobs=4", databaseName({ url })],
    command: "vacuumdb",
    env: postgresEnvironment(url),
  });
}

/**
 * A migration can retire stored lessons, the seed's hand-written ones too, so a development
 * database that keeps its rows gets the seed's Library again once the checkout's migrations or seed
 * change.
 */
export async function updateLibrary({
  url,
  worktree,
}: {
  url: URL;
  worktree: string;
}): Promise<void> {
  const source = await readLibrarySource(worktree);

  if ((await readWrittenLibrary({ url })) === source) {
    return;
  }

  const database = `ALTER DATABASE "${databaseName({ url })}"`;

  // A write that fails partway leaves no hash, so the next start writes again.
  await query({ source: url, sql: `${database} RESET ${LIBRARY_SETTING}` });

  await runDatabaseScript({
    env: urlEnvironment({ url }),
    script: "src/seed-library.ts",
    worktree,
  });

  await recordWrittenLibrary({ source, url });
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
      await migrateDatabase({ database: { url }, worktree });
      await updateLibrary({ url, worktree });
    },
    name: worktreeLock(worktree),
    source: url,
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

export function migrateDatabase({
  database,
  worktree,
}: {
  database: { url: URL };
  worktree: string;
}): Promise<string> {
  return runDatabaseScript({ env: urlEnvironment(database), script: "src/migrate.ts", worktree });
}

async function readAppliedMigrations(source: URL): Promise<string[]> {
  const read = (statement: string) =>
    runStatements({ database: databaseName({ url: source }), source, statements: [statement] });

  const table = await read("SELECT to_regclass('drizzle.__drizzle_migrations')");
  return table ? (await read(`SELECT name FROM ${table}`)).split("\n").filter(Boolean) : [];
}

/**
 * A branch older than `zoonk` can't use a copy of it: its seed and app don't know the newer
 * migrations' columns and constraints, and a migration can't be taken back.
 */
export async function canCopy({
  source,
  worktree,
}: {
  source: URL;
  worktree: string;
}): Promise<boolean> {
  if (!(await hasDatabase(source))) {
    return false;
  }

  const [applied, known] = await Promise.all([
    readAppliedMigrations(source),
    Array.fromAsync(
      glob("*/migration.sql", { cwd: join(worktree, "packages/db/src/migrations") }),
      (file) => dirname(file),
    ),
  ]);

  return applied.every((name) => known.includes(name));
}

/** The regular seed, then core's seed of Library courses and personas, whose plans need core's planner. */
async function seedDevelopmentDatabase({
  env,
  worktree,
}: {
  env: NodeJS.ProcessEnv;
  worktree: string;
}): Promise<void> {
  await runDatabaseScript({ env, script: "src/seed-database.ts", worktree });

  const core = join(worktree, "packages/core");
  const pnpm = getPnpmCommand(env);
  await run({ args: [...pnpm.args, "run", "seed"], command: pnpm.command, cwd: core, env });
}

/** Tests need only the regular seed; a new development database also gets core's Library courses and personas. */
export async function seedDatabase({
  database,
  worktree,
}: {
  database: { mode: DatabaseMode; url: URL };
  worktree: string;
}): Promise<void> {
  const env = urlEnvironment(database);

  await (database.mode === "dev"
    ? seedDevelopmentDatabase({ env, worktree })
    : runDatabaseScript({ env, script: "src/seed-database.ts", worktree }));

  await analyzeDatabase(database);
}

/** `pnpm pr:prove --measure` compares two databases, so each gets statistics before it's measured, however old it is. */
export async function analyzeDevelopmentDatabase(checkout: string): Promise<void> {
  const url = localSource(checkout);

  if (url && (await hasDatabase(url))) {
    await analyzeDatabase({ url });
  }
}
