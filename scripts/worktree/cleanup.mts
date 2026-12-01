import { existsSync, realpathSync } from "node:fs";
import { userInfo } from "node:os";
import { worktreeDatabasePrefix } from "../../packages/db/src/local-database-names.ts";
import { MS_PER_WEEK } from "../../packages/utils/src/date.ts";
import { postgresEnvironment, query, run, sqlLiteral } from "./postgres.mts";

export async function listRemovedWorktrees(source: URL): Promise<string[]> {
  const worktrees = await query({
    source,
    sql: String.raw`SELECT DISTINCT shobj_description(oid, 'pg_database')::jsonb->>'worktree'
FROM pg_database WHERE datname ~ '^zoonk_wt_[a-f0-9]{12}_(dev|test|test_library|e2e)$'
  AND shobj_description(oid, 'pg_database') IS JSON OBJECT`,
  });

  return worktrees.split("\n").filter((path) => path && !existsSync(path));
}

/** Every worktree git still lists, removed folders included until git prunes them. */
async function listRegisteredWorktrees(worktree: string): Promise<string[]> {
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
 * A removed worktree's databases go at once unless a setup marked them since. Otherwise
 * inactivity takes two unchanged observations; resets, restarts, reads and writes all extend
 * retention. A copy without the mark, such as one a Prisma command made before setup could, is
 * marked without a worktree once no registered worktree has its name, so inactivity removes it too.
 */
export async function pruneDatabases({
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
SELECT format('COMMENT ON DATABASE %I IS %L', datname,
  jsonb_build_object('owner', 'zoonk-worktree-v1', 'source', ${sqlLiteral(source.pathname)})::text)
FROM pg_database
WHERE datname ~ '^zoonk_wt_[a-f0-9]{12}_(dev|test|test_library|e2e)$'
  AND shobj_description(oid, 'pg_database') IS NULL
  AND left(datname, 22) <> ALL(ARRAY[${registered.join(", ")}]::text[])
\gexec

CREATE TEMP VIEW zoonk_worktree_activity AS
WITH databases AS (
  SELECT d.datname, s.numbackends,
    CASE WHEN shobj_description(d.oid, 'pg_database') IS JSON OBJECT
      THEN shobj_description(d.oid, 'pg_database')::jsonb ELSE '{}'::jsonb END AS metadata,
    md5(concat_ws(':', s.xact_commit, s.xact_rollback, s.tup_inserted, s.tup_updated,
      s.tup_deleted, s.sessions, s.stats_reset, pg_postmaster_start_time())) AS fingerprint
  FROM pg_database d JOIN pg_stat_database s ON s.datid = d.oid
  WHERE d.datname ~ '^zoonk_wt_[a-f0-9]{12}_(dev|test|test_library|e2e)$'
)
SELECT *, CASE WHEN metadata->>'observedAt' ~ '^[0-9]{13}$'
  THEN (metadata->>'observedAt')::bigint END AS observed_at
FROM databases WHERE metadata->>'owner' = 'zoonk-worktree-v1'
  AND metadata->>'source' = ${sqlLiteral(source.pathname)};

SELECT format('DROP DATABASE %I', datname)
FROM zoonk_worktree_activity
WHERE numbackends = 0 AND metadata->>'worktree' IS DISTINCT FROM ${sqlLiteral(worktree)}
  AND ((metadata->>'worktree' = ANY(ARRAY[${removed.join(", ")}]::text[])
      AND observed_at < ${listedAt})
    OR (metadata->>'fingerprint' = fingerprint
      AND observed_at < extract(epoch FROM clock_timestamp()) * 1000 - ${MS_PER_WEEK}))
  AND pg_try_advisory_lock(hashtext('zoonk-worktree:' || coalesce(metadata->>'worktree', datname)))
\gexec

SELECT format('COMMENT ON DATABASE %I IS %L', datname,
  (metadata || jsonb_build_object('fingerprint', fingerprint,
    'observedAt', floor(extract(epoch FROM clock_timestamp()) * 1000)))::text)
FROM zoonk_worktree_activity
WHERE metadata->>'fingerprint' IS DISTINCT FROM fingerprint
  OR numbackends > 0 OR metadata->>'worktree' = ${sqlLiteral(worktree)}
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
