// Worktree setup starts this file with `node` before a new worktree has dependencies, so nothing it
// imports may come from node_modules.

import { spawn } from "node:child_process";
import { closeSync, existsSync, mkdirSync, openSync, realpathSync } from "node:fs";
import { homedir, userInfo } from "node:os";
import { join, resolve } from "node:path";
import { worktreeDatabasePrefix } from "../../packages/db/src/local-database-names.ts";
import { MS_PER_WEEK } from "../../packages/utils/src/date.ts";
import { localSource } from "./environment.mts";
import { postgresEnvironment, query, run, sqlLiteral } from "./postgres.mts";

/** It looks at every process, so one that's stuck inside macOS makes it wait forever. */
const LSOF_LIMIT_MS = 10_000;

/** Every copy a worktree owns, the ones an agent made by hand from its own included. */
const WORKTREE_DATABASES = "'^zoonk_wt_[a-f0-9]{12}_'";

/** Branches in review start from a few versions of the seed; an older template is built again. */
const KEPT_TEMPLATES = 4;

async function listRemovedWorktrees(source: URL): Promise<string[]> {
  const worktrees = await query({
    source,
    sql: String.raw`SELECT DISTINCT shobj_description(oid, 'pg_database')::jsonb->>'worktree'
FROM pg_database WHERE datname ~ ${WORKTREE_DATABASES}
  AND shobj_description(oid, 'pg_database') IS JSON OBJECT`,
  });

  // A removed worktree can leave a folder behind with a few files in it, but never its `.git`.
  return worktrees.split("\n").filter((path) => path && !existsSync(join(path, ".git")));
}

/** Every worktree git still lists, removed folders included until git prunes them. */
export async function listRegisteredWorktrees(worktree: string): Promise<string[]> {
  const listing = await run({
    args: ["worktree", "list", "--porcelain"],
    command: "git",
    cwd: worktree,
  });

  return listing
    .split("\n")
    .filter((line) => line.startsWith("worktree "))
    .map((line) => line.slice("worktree ".length));
}

export function isInside({ directories, path }: { directories: string[]; path: string }): boolean {
  return directories.some((directory) => path === directory || path.startsWith(`${directory}/`));
}

/** The working directory of each of this user's processes. */
export async function listProcessDirectories(): Promise<{ directory: string; pid: number }[]> {
  const listing = await run({
    args: ["-a", "-d", "cwd", "-u", userInfo().username, "-Fpn"],
    command: "lsof",
    limitMs: LSOF_LIMIT_MS,
  });

  return listing.split(/^p/mu).flatMap((record) => {
    const [pid, ...fields] = record.split("\n");

    return fields
      .filter((field) => field.startsWith("n"))
      .map((field) => ({ directory: field.slice(1), pid: Number(pid) }));
  });
}

function signal(pid: number): boolean {
  try {
    process.kill(pid, "SIGTERM");
    return true;
  } catch {
    return false;
  }
}

export async function stopProcessesInRemovedDirectories(directories: string[]): Promise<number[]> {
  if (directories.length === 0) {
    return [];
  }

  const processes = await listProcessDirectories();

  // T3 recreates a resumed thread's worktree at the same path, so one that came back meanwhile is live.
  const removed = directories.filter((directory) => !existsSync(directory));

  return processes
    .filter(({ directory }) => isInside({ directories: removed, path: directory }))
    .map(({ pid }) => pid)
    .filter((pid) => pid !== process.pid && signal(pid));
}

/**
 * A removed worktree's databases go at once unless a setup marked them since. A copy without the
 * mark, such as one a Prisma command made before setup could, is marked without a worktree once no
 * registered worktree has its name, and goes after a week in which no client connected to it:
 * autovacuum moves the commit and row counts of databases nobody uses, so those can't tell.
 */
async function pruneDatabases({
  source,
  worktree,
}: {
  source: URL;
  worktree: string;
}): Promise<string> {
  const listedAt = Date.now();
  const worktrees = await listRemovedWorktrees(source);
  const removed = worktrees.map((path) => sqlLiteral(path));

  const listed = await listRegisteredWorktrees(worktree);

  // Setup names a worktree's copies after its real path, which git may list through a symlink.
  const registered = listed
    .flatMap((path) => (existsSync(path) ? [path, realpathSync(path)] : [path]))
    .map((path) => sqlLiteral(worktreeDatabasePrefix(path)));

  const script = String.raw`
SELECT pg_try_advisory_lock(hashtext('zoonk-worktree-cleanup')) AS cleanup_lock \gset
\if :cleanup_lock
CREATE TEMP VIEW zoonk_worktree_databases AS
SELECT * FROM (
  SELECT d.datname, s.numbackends, md5(concat_ws(':', s.sessions, s.stats_reset)) AS fingerprint,
    CASE WHEN shobj_description(d.oid, 'pg_database') IS NULL THEN '{"owner": "zoonk-worktree-v1"}'
      WHEN shobj_description(d.oid, 'pg_database') IS JSON OBJECT
      THEN shobj_description(d.oid, 'pg_database')::jsonb ELSE '{}' END AS metadata
  FROM pg_database d JOIN pg_stat_database s ON s.datid = d.oid
  WHERE d.datname ~ ${WORKTREE_DATABASES}
) AS databases WHERE metadata->>'owner' = 'zoonk-worktree-v1';

CREATE TEMP VIEW zoonk_unowned_databases AS
SELECT datname, numbackends, fingerprint, metadata->>'fingerprint' IS NOT DISTINCT FROM fingerprint
  AND numbackends = 0 AS unused, (metadata->>'observedAt')::bigint AS observed_at
FROM zoonk_worktree_databases
WHERE metadata->>'worktree' IS NULL
  AND left(datname, 22) <> ALL(ARRAY[${registered.join(", ")}]::text[]);

SELECT format('DROP DATABASE %I', datname)
FROM zoonk_worktree_databases
WHERE numbackends = 0
  AND metadata->>'worktree' = ANY(ARRAY[${removed.join(", ")}]::text[])
  AND (metadata->>'observedAt')::bigint < ${listedAt}
  AND pg_try_advisory_lock(hashtext('zoonk-worktree:' || (metadata->>'worktree')))
\gexec

SELECT format('DROP DATABASE %I', datname)
FROM zoonk_unowned_databases
WHERE unused AND observed_at < extract(epoch FROM clock_timestamp()) * 1000 - ${MS_PER_WEEK}
\gexec

SELECT format('COMMENT ON DATABASE %I IS %L', datname,
  jsonb_build_object('owner', 'zoonk-worktree-v1', 'fingerprint', fingerprint,
    'observedAt', floor(extract(epoch FROM clock_timestamp()) * 1000))::text)
FROM zoonk_unowned_databases
WHERE NOT unused
\gexec

SELECT format('DROP DATABASE %I', datname) FROM (
  SELECT datname, row_number() OVER (PARTITION BY right(datname, 4) ORDER BY oid DESC) AS age
  FROM pg_database WHERE datname ~ '^zoonk_template_[a-f0-9]{12}_(dev|test)$'
) AS templates
WHERE age > ${KEPT_TEMPLATES} AND pg_try_advisory_lock(hashtext(datname))
\gexec
\endif
`;

  return run({
    args: ["-X", "-w", "-q", "-v", "ON_ERROR_STOP=1", "-f", "-"],
    command: "psql",
    env: postgresEnvironment(source),
    input: script,
  });
}

function log(message: string): void {
  process.stdout.write(`${new Date().toISOString()} ${message}\n`);
}

async function cleanUp(worktree: string): Promise<void> {
  const [primary] = await listRegisteredWorktrees(worktree);
  const source = primary && localSource(primary);

  if (!source) {
    return;
  }

  try {
    const stopped = await stopProcessesInRemovedDirectories(await listRemovedWorktrees(source));

    if (stopped.length > 0) {
      log(`Stopped ${stopped.length} processes still running in removed worktrees.`);
    }
  } catch (error) {
    log(`Skipped stopping processes in removed worktrees: ${String(error)}`);
  }

  // Another worktree's test run locks its database while copying it; a later setup prunes it.
  await pruneDatabases({ source, worktree }).catch((error: unknown) => {
    log(`Skipped pruning idle worktree databases: ${String(error)}`);
  });
}

/** Dropping a database waits for the server's disk, so setup leaves removed worktrees' ones to a process of its own. */
export function startCleanup(): void {
  const directory = join(homedir(), ".cache", "zoonk");
  mkdirSync(directory, { recursive: true });
  const output = openSync(join(directory, "cleanup.log"), "a");

  spawn(process.execPath, [import.meta.filename], {
    detached: true,
    stdio: ["ignore", output, output],
  }).unref();

  closeSync(output);
}

if (import.meta.main) {
  await cleanUp(realpathSync(resolve(import.meta.dirname, "../..")));
}
