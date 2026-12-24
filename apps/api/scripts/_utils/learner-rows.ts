import { type Sql, queryRows, sql, sqlName } from "@zoonk/db";
import { type JsonObject, isJsonObject } from "@zoonk/utils/json";

export const USERS_TABLE = "users";

const NOT_LEARNING = new Set([
  "accounts",
  "evaluation_runs",
  "invitations",
  "members",
  "sessions",
  "subscriptions",
]);

/** Anonymous stats name no learner, and a copy never carries the CLI logins of its source. */
const NOT_LEARNING_PREFIXES = ["anonymous_", "oauth_"];

type ForeignKey = { cascades: boolean; child: string; column: string; parent: string };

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
  const keys = await queryRows(
    sql`
      SELECT
        child.relname AS child,
        parent.relname AS parent,
        child_column.attname AS "column",
        parent_column.attname AS referenced,
        key.confdeltype = 'c' AS cascades,
        cardinality(key.conkey) AS columns
      FROM pg_constraint key
      JOIN pg_class child ON child.oid = key.conrelid
      JOIN pg_class parent ON parent.oid = key.confrelid
      JOIN pg_attribute child_column ON child_column.attrelid = key.conrelid AND child_column.attnum = key.conkey[1]
      JOIN pg_attribute parent_column ON parent_column.attrelid = key.confrelid AND parent_column.attnum = key.confkey[1]
      WHERE key.contype = 'f' AND key.connamespace = current_schema()::regnamespace
    `,
    {
      cascades: "pg/bool@1",
      child: "pg/text@1",
      column: "pg/text@1",
      columns: "pg/int4@1",
      parent: "pg/text@1",
      referenced: "pg/text@1",
    },
  );

  // Copies remap ids, so every reference a copied table holds has to be one column pointing at an `id`.
  const unsupported = keys.find(
    (key) => isLearning(key.child) && (key.columns !== 1 || key.referenced !== "id"),
  );

  if (unsupported) {
    throw new Error(
      `${unsupported.child} references ${unsupported.parent} by something other than its id; copying learners doesn't support that yet.`,
    );
  }

  return keys.map(({ cascades, child, column, parent }) => ({ cascades, child, column, parent }));
}

async function readColumns(): Promise<Map<string, LearnerColumn[]>> {
  const columns = await queryRows(
    sql`
      SELECT table_name AS "table", column_name AS name, data_type AS type
      FROM information_schema.columns
      WHERE table_schema = current_schema()
      ORDER BY table_name, ordinal_position
    `,
    { name: "pg/text@1", table: "pg/text@1", type: "pg/text@1" },
  );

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

function matchAny(conditions: Sql[]): Sql {
  return conditions.reduce((either, condition) => sql`${either} OR ${condition}`);
}

async function readRows({
  filters,
  table,
}: {
  filters: { column: string; ids: string[] }[];
  table: string;
}): Promise<LearnerRow[]> {
  const conditions = filters
    .filter((filter) => filter.ids.length > 0)
    .map((filter) => sql`${sqlName(filter.column)} = ANY(${filter.ids}::uuid[])`);

  if (conditions.length === 0) {
    return [];
  }

  const rows = await queryRows(
    sql`SELECT to_jsonb(learner_row) AS row FROM ${sqlName(table)} learner_row WHERE ${matchAny(conditions)}`,
    { row: "pg/jsonb@1" },
  );

  return rows.flatMap(({ row }) => (isJsonObject(row) ? [row] : []));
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
  const tables = orderParentsFirst(keys, listLearnerTables(keys, new Set([USERS_TABLE])));

  return readTables({ columns, ids: new Map(), keys, tables, userId });
}
