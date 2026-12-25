import { setTimeout as wait } from "node:timers/promises";
import { type ClientBase } from "pg";
import { getErrorCode } from "../error-code";

/**
 * The release still running writes while its database migrates. When two transactions wait for each other,
 * PostgreSQL cancels the one that has waited for `deadlock_timeout`, a second: the migration, or somebody's write.
 *
 * So a migration first takes every table it changes, in one statement that lasts a tenth of that, and then waits
 * for nobody. When it can't have them all it lets go of everything and tries again.
 */
type Mode = "ACCESS EXCLUSIVE" | "EXCLUSIVE" | "SHARE ROW EXCLUSIVE";

const NAME = String.raw`(?:ONLY\s+)?(?:"?public"?\.)?"?(?<name>\w+)"?`;

/** The strongest first. `EXCLUSIVE` waits for a row somebody locked and didn't change yet too. */
const CHANGES = (
  [
    [
      "ACCESS EXCLUSIVE",
      String.raw`\b(?:ALTER|DROP|TRUNCATE)\s+(?:TABLE|INDEX)\s+(?:IF\s+EXISTS\s+)?`,
    ],
    ["ACCESS EXCLUSIVE", String.raw`\bDROP\s+TRIGGER\b[^;]*?\bON\s+`],
    ["EXCLUSIVE", String.raw`\b(?:UPDATE|DELETE\s+FROM)\s+`],
    ["SHARE ROW EXCLUSIVE", String.raw`\b(?:REFERENCES|INSERT\s+INTO|ON)\s+`],
  ] satisfies [Mode, string][]
).map(([mode, change]) => ({ mode, pattern: new RegExp(change + NAME, "giu") }));

const PATIENCE_MS = 300_000;
const PAUSE_MS = 500;

const CANCELED = "57014";
const DEADLOCK = "40P01";
const LOCK_TIMEOUT = "55P03";

class TableBusyError extends Error {
  override name = "TableBusyError";
  readonly table: string | null;

  constructor(table: string | null, options: ErrorOptions) {
    super(`somebody is using ${table ?? "a table"}`, options);
    this.table = table;
  }
}

/** The tables there are, by their name and by each of their indexes'. */
async function readTables(client: ClientBase): Promise<ReadonlyMap<string, string>> {
  const { rows } = await client.query<{ name: string; table: string }>(`
    SELECT tablename AS name, tablename AS table FROM pg_tables WHERE schemaname = 'public'
    UNION ALL SELECT indexname, tablename FROM pg_indexes WHERE schemaname = 'public'
    ORDER BY 1`);

  return new Map(rows.map(({ name, table }) => [name, table]));
}

function findLocks(sql: string, tables: ReadonlyMap<string, string>): Map<string, Mode> {
  const locks = new Map<string, Mode>();

  for (const { mode, pattern } of CHANGES) {
    for (const { groups } of sql.matchAll(pattern)) {
      const table = tables.get(groups?.name ?? "");

      if (table && !locks.has(table)) {
        locks.set(table, mode);
      }
    }
  }

  return locks;
}

/** Call it first in the migration's transaction. `sql` is all it will run, and `first` the tables to start with. */
export async function lockChangedTables(
  client: ClientBase,
  { first, sql }: { first: readonly string[]; sql: string },
): Promise<void> {
  const locks = findLocks(sql, await readTables(client));

  const statements = [...new Set([...first, ...locks.keys()])].flatMap((table) => {
    const mode = locks.get(table);
    return mode ? [`LOCK TABLE "${table}" IN ${mode} MODE;`] : [];
  });

  // `lock_timeout` stays on, for a table the text doesn't name, such as one whose rows go with another's.
  await client.query(`
    SELECT set_config(timeout, (setting::int / 10)::text, true)
    FROM pg_settings settings, (VALUES ('lock_timeout'), ('statement_timeout')) timeouts (timeout)
    WHERE settings.name = 'deadlock_timeout'`);

  try {
    await client.query(`DO $$ BEGIN ${statements.join(" ")} END $$`);
  } catch (error) {
    if (![CANCELED, LOCK_TIMEOUT].includes(getErrorCode(error) ?? "")) {
      throw error;
    }

    const where = error instanceof Error && "where" in error ? String(error.where) : "";
    const table = /LOCK TABLE "(?<table>\w+)"/u.exec(where)?.groups?.table ?? null;
    throw new TableBusyError(table, { cause: error });
  }

  await client.query("SET LOCAL statement_timeout TO DEFAULT");
}

function isBusy(error: unknown): boolean {
  return (
    error instanceof TableBusyError || [DEADLOCK, LOCK_TIMEOUT].includes(getErrorCode(error) ?? "")
  );
}

/**
 * `migrate` is one transaction that starts with `lockChangedTables`, so an attempt that gives up wrote nothing. The
 * next one starts with the table this one couldn't have: whoever uses it then finishes, and nobody new begins.
 */
export async function retryWhileBusy(
  migrate: (first: readonly string[]) => Promise<void>,
): Promise<void> {
  const until = performance.now() + PATIENCE_MS;
  let first: readonly string[] = [];

  for (;;) {
    try {
      // oxlint-disable-next-line no-await-in-loop -- An attempt starts once the one before it let go.
      await migrate(first);
      return;
    } catch (error) {
      if (!isBusy(error) || performance.now() > until) {
        throw error;
      }

      if (error instanceof TableBusyError && error.table) {
        first = [error.table, ...first.filter((table) => table !== error.table)];
      }

      process.stdout.write(
        `The migration let go of its tables and tries again: ${error instanceof Error ? error.message : String(error)}\n`,
      );

      // oxlint-disable-next-line no-await-in-loop -- Whoever waited for it goes first.
      await wait(PAUSE_MS);
    }
  }
}
