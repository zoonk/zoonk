import { existsSync, realpathSync } from "node:fs";
import { userInfo } from "node:os";
import { join } from "node:path";
import { worktreeDatabasePrefix } from "../../packages/db/src/local-database-names.ts";
import { MS_PER_WEEK } from "../../packages/utils/src/date.ts";
import { postgresEnvironment, query, run, sqlLiteral } from "./postgres.mts";

/** It looks at every process, so one that's stuck inside macOS makes it wait forever. */
const LSOF_LIMIT_MS = 10_000;

/** Every copy a worktree owns, the ones an agent made by hand from its own included. */
const WORKTREE_DATABASES = "'^zoonk_wt_[a-f0-9]{12}_'";

export async function listRemovedWorktrees(source: URL): Promise<string[]> {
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
\endif
`;

  return run({
    args: ["-X", "-w", "-q", "-v", "ON_ERROR_STOP=1", "-f", "-"],
    command: "psql",
    env: postgresEnvironment(source),
    input: script,
  });
}
