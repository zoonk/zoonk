import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type DatabaseMode } from "../../packages/db/src/local-database-names.ts";
import { safeAsync } from "../../packages/utils/src/error.ts";
import {
  canCopy,
  migrateDatabase,
  recordWrittenLibrary,
  seedDatabase,
  updateLibrary,
} from "./databases.mts";
import { readLibrarySource } from "./library-source.mts";
import {
  databaseName,
  postgresEnvironment,
  query,
  run,
  runStatements,
  sqlLiteral,
  together,
} from "./postgres.mts";
import { cloneDatabase, fillFromTemplate, templateName } from "./templates.mts";

/**
 * `adopted` is a worktree's copy that setup didn't create, and `kept` the primary checkout's. Only a
 * fresh or adopted database gets the seed, and the ready mark once it's migrated and has its content.
 */
type CheckoutDatabase = {
  mode: DatabaseMode;
  state: "adopted" | "fresh" | "kept" | "ready";
  url: URL;
};

function markStatement({
  database,
  ready,
  worktree,
}: {
  database: { url: URL };
  ready: boolean;
  worktree: string;
}): string {
  const metadata = JSON.stringify({
    observedAt: Date.now(),
    owner: "zoonk-worktree-v1",
    ready,
    worktree,
  });

  return `COMMENT ON DATABASE "${databaseName(database)}" IS ${sqlLiteral(metadata)}`;
}

function markReady({
  database,
  worktree,
}: {
  database: { url: URL };
  worktree: string;
}): Promise<string> {
  return query({ source: database.url, sql: markStatement({ database, ready: true, worktree }) });
}

/**
 * The primary checkout keeps a database its setup didn't create, unmarked. A worktree's copy is
 * named after the worktree's own path, so a worktree adopts one its setup didn't create, such as one
 * a command made before setup ran, keeping its rows; the regular seed only fills in what's
 * missing, so test copies get it again. Only a copy this checkout's setup left unfinished is rebuilt.
 */
async function findDatabase({
  isolated,
  mode,
  url,
  worktree,
}: {
  isolated: boolean;
  mode: DatabaseMode;
  url: URL;
  worktree: string;
}): Promise<CheckoutDatabase> {
  const name = databaseName({ url });

  const state = await query({
    source: url,
    sql: `SELECT CASE
      WHEN shobj_description(oid, 'pg_database') IS JSON OBJECT THEN
        CASE WHEN shobj_description(oid, 'pg_database')::jsonb->>'owner' = 'zoonk-worktree-v1'
          AND shobj_description(oid, 'pg_database')::jsonb->>'worktree' = ${sqlLiteral(worktree)}
        THEN shobj_description(oid, 'pg_database')::jsonb->>'ready' ELSE 'unmanaged' END
      ELSE 'unmanaged' END FROM pg_database WHERE datname = ${sqlLiteral(name)}`,
  });

  if (state === "true") {
    // A fresh mark keeps a cleanup that found this worktree missing from dropping its copies.
    await markReady({ database: { url }, worktree });
    return { mode, state: "ready", url };
  }

  if (state && state !== "false") {
    return { mode, state: isolated ? "adopted" : "kept", url };
  }

  // Never force a disconnect.
  if (state === "false") {
    await query({ source: url, sql: `DROP DATABASE "${name}"` });
  }

  return { mode, state: "fresh", url };
}

export function findDatabases({
  isolated,
  urls,
  worktree,
}: {
  isolated: boolean;
  urls: Record<DatabaseMode, URL>;
  worktree: string;
}): Promise<CheckoutDatabase[]> {
  return together(
    (["dev", "test", "e2e"] as const).map((mode) =>
      findDatabase({ isolated, mode, url: urls[mode], worktree }),
    ),
  );
}

/**
 * Copying a database's files needs nobody connected to it, and PostgreSQL waits five seconds for that
 * before it refuses, so one that's in use isn't tried.
 */
async function cloneIdleDatabase({ source, to }: { source: URL; to: string }): Promise<boolean> {
  const from = databaseName({ url: source });

  const connections = await query({
    source,
    sql: `SELECT count(*) FROM pg_stat_activity WHERE datname = ${sqlLiteral(from)} AND backend_type = 'client backend'`,
  });

  if (connections !== "0") {
    return false;
  }

  // An app can still connect in between.
  const { error } = await safeAsync(() => cloneDatabase({ from, source, to }));
  return !error;
}

async function restoreSourceDatabase({
  database,
  source,
}: {
  database: { url: URL };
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
        databaseName({ url: source }),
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

/** `hasRows` leaves out the full seed: a development copy then only gets the checkout's Library. */
async function finishDatabase({
  database,
  hasRows,
  installed,
  worktree,
}: {
  database: CheckoutDatabase;
  hasRows: boolean;
  installed: Promise<unknown>;
  worktree: string;
}): Promise<void> {
  await installed;
  await migrateDatabase({ database, worktree });

  if (!hasRows) {
    await seedDatabase({ database, worktree });
  } else if (database.mode === "dev") {
    await updateLibrary({ url: database.url, worktree });
  }

  if (database.state === "adopted" || database.state === "fresh") {
    await markReady({ database, worktree });
  }
}

/** `copyFrom` is the primary checkout's `zoonk`, which a worktree's development copy starts as. */
async function buildDatabase({
  copyFrom,
  database,
  installed,
  worktree,
}: {
  copyFrom: URL | null;
  database: CheckoutDatabase;
  installed: Promise<unknown>;
  worktree: string;
}): Promise<void> {
  const name = databaseName(database);
  process.stdout.write(`Building ${name}…\n`);

  const cloned = copyFrom && (await cloneIdleDatabase({ source: copyFrom, to: name }));

  // One command, since an unmarked database would keep whatever rows an interrupted setup left it.
  await runStatements({
    source: database.url,
    statements: [
      ...(cloned ? [] : [`CREATE DATABASE "${name}" TEMPLATE template0`]),
      markStatement({ database, ready: false, worktree }),
    ],
  });

  if (copyFrom && !cloned) {
    await restoreSourceDatabase({ database, source: copyFrom });
  }

  await finishDatabase({ database, hasRows: copyFrom !== null, installed, worktree });
}

async function cloneTemplate({
  database,
  template,
  worktree,
}: {
  database: CheckoutDatabase;
  template: string;
  worktree: string;
}): Promise<void> {
  const { url } = database;
  await cloneDatabase({ from: template, source: url, to: databaseName({ url }) });

  if (database.mode === "dev") {
    await recordWrittenLibrary({ source: await readLibrarySource(worktree), url });
  }

  await markReady({ database, worktree });
}

/**
 * A worktree's fresh databases start as clones of a template that an earlier worktree with the same
 * migrations and seed left, so only the first of them waits for a build. Test and E2E databases have
 * the same content, so they share one.
 */
async function fillDatabases({
  databases,
  installed,
  source,
  worktree,
}: {
  databases: CheckoutDatabase[];
  installed: Promise<unknown>;
  source: URL;
  worktree: string;
}): Promise<void> {
  const development = databases.filter(({ mode }) => mode === "dev");
  const tests = databases.filter(({ mode }) => mode !== "dev");

  // A development database that's already there doesn't need `zoonk`, so a rerun never reads it.
  const copyFrom = development.length > 0 && (await canCopy({ source, worktree })) ? source : null;

  const fill = async ([first, ...others]: CheckoutDatabase[], from: URL | null) => {
    if (!first) {
      return;
    }

    const template = await templateName({ copyFrom: from, worktree });

    await fillFromTemplate({
      build: (database) => buildDatabase({ copyFrom: from, database, installed, worktree }),
      clone: (database) => cloneTemplate({ database, template, worktree }),
      databases: [first, ...others],
      source,
      template,
    });
  };

  await together([
    // Without a `zoonk` it can copy, core's planner writes the rows, and its code isn't in a template's name.
    copyFrom
      ? fill(development, copyFrom)
      : together(
          development.map((database) => buildDatabase({ copyFrom, database, installed, worktree })),
        ),
    fill(tests, null),
  ]);
}

/** Brings the checkout's three databases up to date, creating the ones it doesn't have. */
export async function setUpDatabases({
  installed,
  isolated,
  source,
  urls,
  worktree,
}: {
  installed: Promise<unknown>;
  isolated: boolean;
  source: URL;
  urls: Record<DatabaseMode, URL>;
  worktree: string;
}): Promise<string[]> {
  const databases = await findDatabases({ isolated, urls, worktree });
  const fresh = databases.filter(({ state }) => state === "fresh");

  const finished = databases
    .filter(({ state }) => state !== "fresh")
    .map((database) => {
      const hasRows = database.state !== "adopted" || database.mode === "dev";
      return finishDatabase({ database, hasRows, installed, worktree });
    });

  const created = isolated
    ? [fillDatabases({ databases: fresh, installed, source, worktree })]
    : fresh.map((database) => buildDatabase({ copyFrom: null, database, installed, worktree }));

  await together([...finished, ...created]);
  return databases.map((database) => databaseName(database));
}
