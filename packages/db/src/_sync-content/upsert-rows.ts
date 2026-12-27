import { type Client, escapeIdentifier } from "pg";
import { type TableRows, getRowKey, getUpsertClause, insertRows } from "./rows";

export type IdMap = ReadonlyMap<string, string>;

/**
 * A row whose key changed since the last sync still has its id here, so it takes its new key before
 * anything looks for it by that key. When another local row holds the new key, that row is the match.
 */
export async function updateLocalKeys({
  data,
  destination,
  key,
  table,
}: {
  data: TableRows;
  destination: Client;
  key: string[];
  table: string;
}): Promise<void> {
  const name = escapeIdentifier(table);
  const columns = key.map((column) => escapeIdentifier(column));
  const keyOf = (row: string) => `(${columns.map((column) => `${row}.${column}`).join(", ")})`;

  const rows = data.rows.map((row) =>
    Object.fromEntries(["id", ...key].map((column) => [column, row[column]])),
  );

  await destination.query(
    `UPDATE ${name} local
        SET ${columns.map((column) => `${column} = incoming.${column}`).join(", ")}
       FROM json_populate_recordset(NULL::${name}, $1::json) incoming
      WHERE local.id = incoming.id
        AND ${keyOf("local")} IS DISTINCT FROM ${keyOf("incoming")}
        AND NOT EXISTS (SELECT 1 FROM ${name} other WHERE ${keyOf("other")} = ${keyOf("incoming")})`,
    [JSON.stringify(rows)],
  );
}

export async function upsertRows({
  conflict,
  data,
  destination,
  keep,
  keepWhenNull,
  table,
}: {
  conflict: string[];
  data: TableRows;
  destination: Client;
  keep: string[];
  keepWhenNull?: string[];
  table: string;
}): Promise<IdMap> {
  await updateLocalKeys({ data, destination, key: conflict, table });

  const returned = await insertRows({
    data,
    destination,
    suffix: getUpsertClause({
      columns: data.columns,
      conflict,
      keep: ["id", ...keep],
      keepWhenNull,
      returning: ["id", ...conflict],
      table,
    }),
    table,
  });

  const destinationIds = new Map(returned.map((row) => [getRowKey(row, conflict), row.id]));

  return new Map(
    data.rows.flatMap((row) => {
      const destinationId = destinationIds.get(getRowKey(row, conflict));
      return row.id && destinationId ? [[row.id, destinationId] as const] : [];
    }),
  );
}
