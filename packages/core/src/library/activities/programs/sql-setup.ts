import { type ActivityCell } from "../activity-expected-answer";
import { MAX_ANSWER_ITEMS, MAX_ANSWER_TEXT } from "../answer-limits";
import { MAX_QUERY_ROWS, capProgramText } from "./program-limits";

type ColumnType = "integer" | "real" | "text";

export type SqlTable = {
  columns: readonly { name: string; type: ColumnType }[];
  name: string;
  rows: readonly (readonly ActivityCell[])[];
};

export function queryColumnsFit(columns: readonly string[]): boolean {
  return (
    columns.length <= MAX_ANSWER_ITEMS && columns.every((name) => name.length <= MAX_ANSWER_TEXT)
  );
}

export type SqlStatement = { params: ActivityCell[]; sql: string };

/**
 * SQLite's own functions only: sql.js's legacy extensions (a natural-log `log`, `stdev`, `median`…)
 * are deprecated and leave in its next major (https://github.com/sql-js/sql.js/pull/647). The
 * player and the iPhone's worker start sql.js with it too.
 */
export const SQL_JS_CONFIG = { useOldExtensionFunctions: false };

/**
 * `lastTable(db, query)` for every sql.js runner: the last statement that returned a table, with
 * its columns even when no row matched, which sql.js's `db.exec` leaves out. It keeps one row past
 * what an answer can hold, so a runaway join is refused without carrying every row, and reads an
 * infinite number as null, as JSON carries it to the server.
 */
export const SQL_LAST_TABLE_SOURCE = `function lastTable(db, query) {
  const cell = (value) => {
    if (value instanceof Uint8Array) return "[blob]";
    return typeof value === "number" && !Number.isFinite(value) ? null : value;
  };
  let table = { columns: [], rows: [] };
  for (const statement of db.iterateStatements(query)) {
    const columns = statement.getColumnNames();
    const rows = [];
    while (statement.step()) {
      if (rows.length <= ${MAX_QUERY_ROWS}) rows.push(statement.get().map(cell));
    }
    if (columns.length > 0) table = { columns, rows };
  }
  return table;
}`;

const SQL_TYPES: Record<ColumnType, string> = { integer: "INTEGER", real: "REAL", text: "TEXT" };

function quoteIdentifier(name: string): string {
  return `"${name.replaceAll('"', '""')}"`;
}

export function sqlSetupStatements(tables: readonly SqlTable[]): SqlStatement[] {
  return tables.flatMap((table) => {
    const name = quoteIdentifier(table.name);

    const columns = table.columns
      .map((column) => `${quoteIdentifier(column.name)} ${SQL_TYPES[column.type]}`)
      .join(", ");

    const placeholders = table.columns.map(() => "?").join(", ");

    return [
      { params: [], sql: `CREATE TABLE ${name} (${columns});` },
      ...table.rows.map((row) => ({
        params: [...row],
        sql: `INSERT INTO ${name} VALUES (${placeholders});`,
      })),
    ];
  });
}

export function toSqlCell(value: unknown): ActivityCell {
  if (value === null || typeof value === "number") {
    return value;
  }

  return capProgramText(typeof value === "string" ? value : (JSON.stringify(value) ?? ""));
}
