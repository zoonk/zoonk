import { logInfo } from "@zoonk/utils/logger";
import { type Client, escapeIdentifier } from "pg";
import { OWNED_ROWS } from "./destination";
import { runInOrder } from "./rows";
import { type SourceCatalog } from "./source";
import { type IdMap } from "./upsert-rows";

type ForeignKey = { column_name: string; referenced_table: string; table_name: string };

const OWNED_TABLES = OWNED_ROWS.map(({ table }) => table);

/** Written for one screen, so it goes with a removed one, as when the app deletes a replaced screen. */
const SCREEN_CONTENT = [
  "library_step_sources",
  "step_example_lines",
  "tutor_figures",
  "tutor_shared_answers",
];

async function readForeignKeys(destination: Client): Promise<ForeignKey[]> {
  const result = await destination.query<ForeignKey>(
    `SELECT constraints.conrelid::regclass::text AS table_name,
            columns.attname AS column_name,
            constraints.confrelid::regclass::text AS referenced_table
       FROM pg_constraint constraints
       JOIN pg_attribute columns
         ON columns.attrelid = constraints.conrelid AND columns.attnum = constraints.conkey[1]
      WHERE constraints.contype = 'f'
        AND cardinality(constraints.conkey) = 1
        AND constraints.confrelid::regclass::text = ANY($1::text[])
        AND constraints.conrelid::regclass::text <> ALL($2::text[])
      ORDER BY 1, 2`,
    [OWNED_TABLES, SCREEN_CONTENT],
  );

  return result.rows;
}

/** Leaves in `sync_owned` only the rows the source doesn't have. */
async function forgetCopiedRows({
  catalog,
  courseIds,
  destination,
}: {
  catalog: SourceCatalog;
  courseIds: IdMap;
  destination: Client;
}): Promise<void> {
  await runInOrder(
    OWNED_TABLES.map((table) => () => {
      const ids =
        table === "courses" ? [...courseIds.values()] : catalog[table].rows.map((row) => row.id);

      return destination.query(
        "DELETE FROM sync_owned WHERE table_name = $1 AND id = ANY($2::uuid[])",
        [table, ids],
      );
    }),
  );
}

/** A lesson can hold several versions of a screen, so the newest stands for its position. */
async function findReplacements(destination: Client): Promise<void> {
  await destination.query(
    `CREATE TEMP TABLE sync_replacements (
       table_name text NOT NULL,
       id uuid NOT NULL,
       new_id uuid NOT NULL,
       PRIMARY KEY (table_name, id)
     ) ON COMMIT DROP`,
  );

  await runInOrder(
    OWNED_ROWS.map(
      ({ keys, table }) =>
        () =>
          destination.query(
            `INSERT INTO sync_replacements
             SELECT DISTINCT ON (missing.id) '${table}', missing.id, current.id
               FROM sync_owned missing
              CROSS JOIN unnest(missing.keys) WITH ORDINALITY AS wanted(key, rank)
               JOIN (SELECT id, unnest(${keys}) AS key, ${table === "library_steps" ? "version" : "1 AS version"}
                       FROM ${table}
                      WHERE id NOT IN (SELECT id FROM sync_owned WHERE table_name = '${table}')) current
                 ON current.key = wanted.key
              WHERE missing.table_name = '${table}'
              ORDER BY missing.id, wanted.rank, current.version DESC`,
          ),
    ),
  );
}

async function moveLinks({
  destination,
  foreignKeys,
}: {
  destination: Client;
  foreignKeys: ForeignKey[];
}): Promise<void> {
  await runInOrder(
    foreignKeys.map((foreignKey) => async () => {
      const column = escapeIdentifier(foreignKey.column_name);

      const result = await destination.query(
        `UPDATE ${foreignKey.table_name} ref SET ${column} = replacement.new_id
           FROM sync_replacements replacement
          WHERE replacement.table_name = $1 AND ref.${column} = replacement.id`,
        [foreignKey.referenced_table],
      );

      if (result.rowCount) {
        logInfo(
          `Moved ${result.rowCount} local ${foreignKey.table_name}.${foreignKey.column_name} links`,
        );
      }
    }),
  );
}

function getStayingRowsFilter(table: string): string {
  return OWNED_TABLES.some((owned) => owned === table)
    ? `AND ref.id NOT IN (SELECT id FROM sync_owned WHERE table_name = '${table}')`
    : "";
}

async function assertNoLinks({
  destination,
  foreignKeys,
}: {
  destination: Client;
  foreignKeys: ForeignKey[];
}): Promise<void> {
  const counts = await runInOrder(
    foreignKeys.map((foreignKey) => async () => {
      const result = await destination.query<{ count: number }>(
        `SELECT count(*)::int AS count FROM ${foreignKey.table_name} ref
          WHERE ref.${escapeIdentifier(foreignKey.column_name)} IN
                (SELECT id FROM sync_owned WHERE table_name = $1)
            ${getStayingRowsFilter(foreignKey.table_name)}`,
        [foreignKey.referenced_table],
      );

      return { count: result.rows[0]?.count ?? 0, foreignKey };
    }),
  );

  const blocking = counts.filter(({ count }) => count > 0);

  if (blocking.length > 0) {
    const list = blocking
      .map(
        ({ count, foreignKey }) => `${foreignKey.table_name}.${foreignKey.column_name} (${count})`,
      )
      .join(", ");

    throw new Error(`Local rows point at catalog content the source doesn't have: ${list}`);
  }
}

/**
 * Run it after the copy. What points at a removed row moves to the source's row with the same key,
 * and the whole sync rolls back when there is none.
 */
export async function removeMissingRows({
  catalog,
  courseIds,
  destination,
}: {
  catalog: SourceCatalog;
  courseIds: IdMap;
  destination: Client;
}): Promise<void> {
  await forgetCopiedRows({ catalog, courseIds, destination });
  await findReplacements(destination);

  const foreignKeys = await readForeignKeys(destination);
  await moveLinks({ destination, foreignKeys });
  await assertNoLinks({ destination, foreignKeys });

  const removed = await runInOrder(
    OWNED_TABLES.map((table) => async () => {
      const result = await destination.query(
        `DELETE FROM ${table} WHERE id IN (SELECT id FROM sync_owned WHERE table_name = $1)`,
        [table],
      );

      return `${result.rowCount ?? 0} ${table}`;
    }),
  );

  logInfo(`Removed ${removed.join(", ")} from local zoonk`);
}
