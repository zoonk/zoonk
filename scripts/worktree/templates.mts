import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { readLibrarySource } from "./library-source.mts";
import {
  databaseName,
  hasDatabase,
  runStatements,
  together,
  withDatabaseLock,
} from "./postgres.mts";

const KEY_LENGTH = 12;

/**
 * Changes with every row written to the database, and with a truncated table's new file. PostgreSQL
 * counts what an app wrote up to ten seconds later while the app stays connected, so a template can
 * be that far behind. A server crash empties the counters, which the reset time shows.
 */
function readRowChanges(database: URL): Promise<string> {
  return runStatements({
    database: databaseName({ url: database }),
    source: database,
    statements: [
      `SELECT md5(concat_ws(':',
        (SELECT oid FROM pg_database WHERE datname = current_database()),
        (SELECT stats_reset FROM pg_stat_checkpointer),
        string_agg(concat_ws(':', relid, pg_relation_filenode(relid), n_tup_ins, n_tup_upd, n_tup_del), ',' ORDER BY relid)))
      FROM pg_stat_user_tables`,
    ],
  });
}

/**
 * Names the template with everything its rows come from: the checkout's migrations and seed, the
 * development database it copies, and the day, since the seed writes dates around today.
 */
export async function templateName({
  copyFrom,
  worktree,
}: {
  copyFrom: URL | null;
  worktree: string;
}): Promise<string> {
  const parts = await Promise.all([
    readLibrarySource(worktree),
    readFile(join(worktree, "packages/db/src/seed-database.ts"), "utf8"),
    copyFrom ? readRowChanges(copyFrom) : "",
  ]);

  const day = new Date().toDateString();
  const hash = createHash("sha256");

  for (const part of [...parts, day]) {
    hash.update(part).update("\0");
  }

  return `zoonk_template_${hash.digest("hex").slice(0, KEY_LENGTH)}_${copyFrom ? "dev" : "test"}`;
}

/**
 * Clones the files copy-on-write, which takes a fraction of a second and almost no disk, planner
 * statistics included. Nobody may be connected to `from`.
 */
export function cloneDatabase({
  from,
  options = "",
  source,
  to,
}: {
  from: string;
  options?: string;
  source: URL;
  to: string;
}): Promise<string> {
  return runStatements({
    source,
    statements: [
      // PostgreSQL on Windows can only copy.
      ...(process.platform === "win32" ? [] : ["SET file_copy_method = clone"]),
      `CREATE DATABASE "${to}" TEMPLATE "${from}" STRATEGY FILE_COPY ${options}`,
    ],
  });
}

/**
 * Worktrees that need the same template take turns, so the first one builds it and the others clone
 * it instead of all building at once.
 */
export async function fillFromTemplate<Database extends { url: URL }>({
  build,
  clone,
  databases: [first, ...others],
  source,
  template,
}: {
  build: (database: Database) => Promise<void>;
  clone: (database: Database) => Promise<void>;
  databases: [Database, ...Database[]];
  source: URL;
  template: string;
}): Promise<void> {
  await withDatabaseLock({
    action: async () => {
      if (await hasDatabase(new URL(`/${template}`, source))) {
        await together([first, ...others].map((database) => clone(database)));
        return;
      }

      await build(first);

      await cloneDatabase({
        from: databaseName(first),
        // A connection to a template would stop every clone.
        options: "ALLOW_CONNECTIONS false",
        source,
        to: template,
      });

      await together(others.map((database) => clone(database)));
    },
    name: template,
    source,
  });
}
