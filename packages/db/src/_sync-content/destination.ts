import { logInfo } from "@zoonk/utils/logger";
import { type Client, escapeIdentifier, escapeLiteral } from "pg";
import {
  CATALOG_ORGANIZATIONS,
  CATALOG_ROWS,
  CONTENT_TABLES,
  type ContentTable,
  NOT_SEEDED,
} from "./metadata";
import { LEARNER_REFERENCES } from "./preserve";
import { type TableRows, getColumnValues, runInOrder } from "./rows";

const PUBLIC_LIBRARY_TABLES = ["library_lessons", "library_chapters", "skills"] as const;

const CHILD_REMOVALS = [
  { column: "lesson_id", parent: "library_lessons", table: "library_steps" },
  { column: "skill_id", parent: "skills", table: "items" },
] as const;

/** Everything that shows a picture or plays a recording, and the row it stays or goes with. */
const MEDIA_USES = [
  { id: "id", owner: "library_steps", table: "library_steps" },
  { id: "step_id", owner: "library_steps", table: "library_step_option_pictures" },
  { id: "id", owner: "items", table: "items" },
  { id: "id", owner: "item_sets", table: "item_sets" },
] as const;

const REMOVED_TABLES: readonly ContentTable[] = [
  "courses",
  ...PUBLIC_LIBRARY_TABLES,
  "item_sets",
  "media_assets",
  ...CHILD_REMOVALS.map((removal) => removal.table),
];

function selectPublicRows(table: string): string {
  return `SELECT ${escapeLiteral(table)}, id FROM ${escapeIdentifier(table)} WHERE ${CATALOG_ROWS}`;
}

function selectChildRows({ column, parent, table }: (typeof CHILD_REMOVALS)[number]): string {
  return `SELECT ${escapeLiteral(table)}, id FROM ${escapeIdentifier(table)}
           WHERE ${escapeIdentifier(column)} IN
                 (SELECT id FROM sync_removed WHERE table_name = ${escapeLiteral(parent)})`;
}

/** A set goes once no question that stays belongs to it. */
function selectReplacedItemSets(): string {
  return `SELECT 'item_sets', id FROM item_sets
           WHERE id NOT IN (
             SELECT set_id FROM items
              WHERE set_id IS NOT NULL
                AND id NOT IN (SELECT id FROM sync_removed WHERE table_name = 'items'))`;
}

function selectReplacedMedia(): string {
  const stayingUses = MEDIA_USES.map(
    ({ id, owner, table }) =>
      `SELECT media_asset_id FROM ${table}
        WHERE media_asset_id IS NOT NULL
          AND ${id} NOT IN (SELECT id FROM sync_removed WHERE table_name = '${owner}')`,
  );

  return `SELECT 'media_assets', id FROM media_assets
           WHERE ${CATALOG_ROWS} AND id NOT IN (${stayingUses.join(" UNION ALL ")})`;
}

type ForeignKey = { column_name: string; referenced_table: string; table_name: string };

/**
 * Never lists learners' own courses, private or seeded content, the rows under them or the pictures
 * they show.
 */
export async function markRemovedContent({
  courses,
  destination,
}: {
  courses: TableRows;
  destination: Client;
}): Promise<void> {
  const courseKeys = [
    getColumnValues(courses, "organization_id"),
    getColumnValues(courses, "slug"),
  ];

  const ownCourses = await destination.query<{ slug: string }>(
    `SELECT slug FROM courses WHERE user_id IS NOT NULL
      AND (organization_id, slug) IN (SELECT * FROM unnest($1::uuid[], $2::text[]))`,
    courseKeys,
  );

  if (ownCourses.rows[0]) {
    throw new Error(`A local learner's course uses the catalog slug "${ownCourses.rows[0].slug}"`);
  }

  await destination.query(
    `CREATE TEMP TABLE sync_removed (
       table_name text NOT NULL,
       id uuid NOT NULL,
       PRIMARY KEY (table_name, id)
     ) ON COMMIT DROP`,
  );

  await destination.query(
    `INSERT INTO sync_removed
     SELECT 'courses', id FROM courses
      WHERE organization_id IN (${CATALOG_ORGANIZATIONS}) AND user_id IS NULL AND ${NOT_SEEDED}
        AND (organization_id, slug) NOT IN (SELECT * FROM unnest($1::uuid[], $2::text[]))`,
    courseKeys,
  );

  await destination.query(
    `INSERT INTO sync_removed ${PUBLIC_LIBRARY_TABLES.map((table) => selectPublicRows(table)).join(" UNION ALL ")}`,
  );

  await destination.query(
    `INSERT INTO sync_removed ${CHILD_REMOVALS.map((removal) => selectChildRows(removal)).join(" UNION ALL ")}`,
  );

  await destination.query(`INSERT INTO sync_removed ${selectReplacedItemSets()}`);
  await destination.query(`INSERT INTO sync_removed ${selectReplacedMedia()}`);
}

function isCheckedReference(foreignKey: ForeignKey): boolean {
  const table = foreignKey.table_name;

  const isLearnerReference = LEARNER_REFERENCES.some(
    (reference) => reference.table === table && reference.column === foreignKey.column_name,
  );

  const isCopiedChild =
    CONTENT_TABLES.some((content) => content === table) &&
    !REMOVED_TABLES.some((removed) => removed === table);

  return !isLearnerReference && !isCopiedChild;
}

function getKeptRowsFilter(table: string): string {
  return REMOVED_TABLES.some((removed) => removed === table)
    ? `AND ref.id NOT IN (SELECT id FROM sync_removed WHERE table_name = ${escapeLiteral(table)})`
    : "";
}

async function countReferences({
  destination,
  foreignKey,
}: {
  destination: Client;
  foreignKey: ForeignKey;
}): Promise<number> {
  const table = escapeIdentifier(foreignKey.table_name);
  const column = escapeIdentifier(foreignKey.column_name);

  const result = await destination.query<{ count: number }>(
    `SELECT count(*)::int AS count FROM ${table} ref
      WHERE ref.${column} IN (SELECT id FROM sync_removed WHERE table_name = $1)
        ${getKeptRowsFilter(foreignKey.table_name)}`,
    [foreignKey.referenced_table],
  );

  return result.rows[0]?.count ?? 0;
}

/** Throws before anything is removed when rows the sync can't restore point at rows it replaces. */
export async function assertNoUnkeptReferences(destination: Client): Promise<void> {
  const foreignKeys = await destination.query<ForeignKey>(
    `SELECT constraints.conrelid::regclass::text AS table_name,
            columns.attname AS column_name,
            constraints.confrelid::regclass::text AS referenced_table
       FROM pg_constraint constraints
       JOIN pg_attribute columns
         ON columns.attrelid = constraints.conrelid AND columns.attnum = constraints.conkey[1]
      WHERE constraints.contype = 'f'
        AND cardinality(constraints.conkey) = 1
        AND constraints.confrelid::regclass::text = ANY($1::text[])
      ORDER BY 1, 2`,
    [REMOVED_TABLES],
  );

  const checked = foreignKeys.rows.filter((foreignKey) => isCheckedReference(foreignKey));

  const counts = await runInOrder(
    checked.map((foreignKey) => async () => ({
      count: await countReferences({ destination, foreignKey }),
      foreignKey,
    })),
  );

  const blocking = counts.filter(({ count }) => count > 0);

  if (blocking.length > 0) {
    const list = blocking
      .map(
        ({ count, foreignKey }) => `${foreignKey.table_name}.${foreignKey.column_name} (${count})`,
      )
      .join(", ");

    throw new Error(
      `Local rows point at catalog content the sync replaces and can't restore: ${list}`,
    );
  }
}

export async function clearDestinationContent({
  destination,
}: {
  destination: Client;
}): Promise<void> {
  const removed = await runInOrder(
    ["courses", ...PUBLIC_LIBRARY_TABLES, "item_sets", "media_assets"].map((table) => async () => {
      const result = await destination.query(
        `DELETE FROM ${escapeIdentifier(table)}
          WHERE id IN (SELECT id FROM sync_removed WHERE table_name = $1)`,
        [table],
      );

      return `${result.rowCount ?? 0} ${table}`;
    }),
  );

  await destination.query(
    `DELETE FROM course_categories
      WHERE course_id IN (SELECT id FROM courses
                           WHERE organization_id IN (${CATALOG_ORGANIZATIONS})
                             AND user_id IS NULL AND ${NOT_SEEDED})`,
  );

  logInfo(`Removed ${removed.join(", ")} from local zoonk`);
}
