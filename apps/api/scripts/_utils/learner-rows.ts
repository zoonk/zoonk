import { db, sql } from "@zoonk/db";
import { type JsonObject } from "@zoonk/utils/json";

export const USERS_TABLE = "users";

/** A trigger writes `tutor_question_activity` as each copied question goes in. */
const NOT_LEARNING = new Set([
  "accounts",
  "evaluation_runs",
  "invitations",
  "members",
  "school_logins",
  "sessions",
  "subscriptions",
  "tutor_question_activity",
]);

/**
 * Anonymous stats name no learner, a copy never carries the CLI logins of its source, a company's page is the same one
 * for a copy, and what somebody does at a company stays out when the copy isn't on its list.
 */
const NOT_LEARNING_PREFIXES = ["academy_", "anonymous_", "oauth_", "practice_", "teams_"];

type ForeignKey = {
  cascades: boolean;
  child: string;
  column: string;
  /** One column that points at an `id`. */
  isById: boolean;
  parent: string;
};

export type LearnerRow = JsonObject;

export type LearnerColumn = { name: string; type: string };

export type LearnerTable = {
  columns: LearnerColumn[];
  name: string;
  rows: LearnerRow[];
  selfReferences: string[];
};

function isLearning(table: string): boolean {
  return (
    !NOT_LEARNING.has(table) && !NOT_LEARNING_PREFIXES.some((prefix) => table.startsWith(prefix))
  );
}

async function readForeignKeys(): Promise<ForeignKey[]> {
  const { rows } = await db.execute<ForeignKey>(sql`
    SELECT
      child.relname AS child,
      parent.relname AS parent,
      child_column.attname AS "column",
      cardinality(key.conkey) = 1 AND parent_column.attname = 'id' AS "isById",
      key.confdeltype = 'c' AS cascades
    FROM pg_constraint key
    JOIN pg_class child ON child.oid = key.conrelid
    JOIN pg_class parent ON parent.oid = key.confrelid
    JOIN pg_attribute child_column ON child_column.attrelid = key.conrelid AND child_column.attnum = key.conkey[1]
    JOIN pg_attribute parent_column ON parent_column.attrelid = key.confrelid AND parent_column.attnum = key.confkey[1]
    WHERE key.contype = 'f' AND key.connamespace = current_schema()::regnamespace
  `);

  return rows;
}

/** Copies remap ids, so every reference a copied table holds has to be one column pointing at an `id`. */
function checkCopies(keys: ForeignKey[], dataTables: ReadonlySet<string>): void {
  const unsupported = keys.find((key) => dataTables.has(key.child) && !key.isById);

  if (unsupported) {
    throw new Error(
      `${unsupported.child} references ${unsupported.parent} by something other than its id; copying learners doesn't support that yet.`,
    );
  }
}

async function readColumns(): Promise<Map<string, LearnerColumn[]>> {
  const { rows: columns } = await db.execute<LearnerColumn & { table: string }>(sql`
    SELECT table_name AS "table", column_name AS name, data_type AS type
    FROM information_schema.columns
    WHERE table_schema = current_schema()
    ORDER BY table_name, ordinal_position
  `);

  return Map.groupBy(columns, (column) => column.table);
}

function listLearnerTables(keys: ForeignKey[], tables: ReadonlySet<string>): Set<string> {
  const reached = keys
    .filter((key) => key.cascades && tables.has(key.parent) && !tables.has(key.child))
    .map((key) => key.child)
    .filter((table) => isLearning(table));

  return reached.length === 0
    ? new Set(tables)
    : listLearnerTables(keys, new Set([...tables, ...reached]));
}

function orderParentsFirst(keys: ForeignKey[], tables: ReadonlySet<string>): string[] {
  if (tables.size === 0) {
    return [];
  }

  const ready = [...tables].filter((table) =>
    keys.every((key) => key.child !== table || key.parent === table || !tables.has(key.parent)),
  );

  if (ready.length === 0) {
    throw new Error(`These tables reference each other in a cycle: ${[...tables].join(", ")}.`);
  }

  const rest = new Set([...tables].filter((table) => !ready.includes(table)));

  return [...ready.toSorted(), ...orderParentsFirst(keys, rest)];
}

async function readRows({
  filters,
  table,
}: {
  filters: { column: string; ids: string[] }[];
  table: string;
}): Promise<LearnerRow[]> {
  const used = filters.filter((filter) => filter.ids.length > 0);

  if (used.length === 0) {
    return [];
  }

  const conditions = used.map(
    ({ column, ids }) => sql`${sql.identifier(column)} = ANY(${sql.param(ids)}::uuid[])`,
  );

  const { rows } = await db.execute<{ row: LearnerRow }>(
    sql`SELECT to_jsonb(learner_row) AS row FROM ${sql.identifier(table)} learner_row WHERE ${sql.join(conditions, sql` OR `)}`,
  );

  return rows.map(({ row }) => row);
}

export function listIds(rows: LearnerRow[]): string[] {
  return rows.flatMap((row) => (typeof row.id === "string" ? [row.id] : []));
}

function listFilters({
  ids,
  keys,
  table,
  userId,
}: {
  ids: ReadonlyMap<string, string[]>;
  keys: ForeignKey[];
  table: string;
  userId: string;
}) {
  if (table === USERS_TABLE) {
    return [{ column: "id", ids: [userId] }];
  }

  return keys
    .filter((key) => key.cascades && key.child === table && key.parent !== table)
    .map((key) => ({ column: key.column, ids: ids.get(key.parent) ?? [] }));
}

async function readTables({
  columns,
  ids,
  keys,
  tables,
  userId,
}: {
  columns: ReadonlyMap<string, LearnerColumn[]>;
  ids: ReadonlyMap<string, string[]>;
  keys: ForeignKey[];
  tables: string[];
  userId: string;
}): Promise<LearnerTable[]> {
  const [table, ...rest] = tables;

  if (!table) {
    return [];
  }

  const rows = await readRows({ filters: listFilters({ ids, keys, table, userId }), table });

  const read = {
    columns: columns.get(table) ?? [],
    name: table,
    rows,
    selfReferences: keys
      .filter((key) => key.child === table && key.parent === table)
      .map((key) => key.column),
  };

  const later = await readTables({
    columns,
    ids: new Map([...ids, [table, listIds(rows)]]),
    keys,
    tables: rest,
    userId,
  });

  return [read, ...later];
}

/** Shared Library content has no owner, so it stays out and the learner's rows keep pointing at it. */
export async function readLearner(userId: string): Promise<LearnerTable[]> {
  const [keys, columns] = await Promise.all([readForeignKeys(), readColumns()]);
  const learning = listLearnerTables(keys, new Set([USERS_TABLE]));
  checkCopies(keys, learning);

  return readTables({
    columns,
    ids: new Map(),
    keys,
    tables: orderParentsFirst(keys, learning),
    userId,
  });
}
