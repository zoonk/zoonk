import { type DataObservation } from "@zoonk/ai/tasks/data-tables/confirmed-data-table";
import { type DataCell, type DataGrid } from "./data-grids";
import { hasLetterCategories, readPrintedValue } from "./printed-values";

/** A chart or a map shows a few dozen points at most. */
const MAX_OBSERVATIONS = 60;

const MIN_VALUES = 2;
const MAX_EVIDENCE_CELL_LENGTH = 160;

type DataTableSelection = {
  categorical: boolean;
  table: number;
  columnHeaderRows: number[];
  rowHeaderColumns: number[];
  observations: { column: number; row: number }[];
};

export type DataTableCells = Omit<DataTableSelection, "observations"> & {
  artifactUrl: string;
  observations: (Position & { id: string })[];
  pageUrl: string | null;
};

export type ReplayedTable = {
  observations: DataObservation[];
  evidence: string;
  /** The header rows and each observation's row as the artifact prints them, one line each. */
  excerpt: string[];
  selection: DataTableSelection;
};

type Position = { column: number; row: number };

function cellAt({ grid, position }: { grid: DataGrid; position: Position }): DataCell | undefined {
  return grid.rows[position.row]?.[position.column];
}

function joinLabels(labels: readonly string[]): string {
  return [...new Set(labels.filter(Boolean))].join(", ");
}

function rowLabel({
  grid,
  position,
  selection,
}: {
  grid: DataGrid;
  position: Position;
  selection: DataTableSelection;
}): string {
  return joinLabels(
    selection.rowHeaderColumns.map(
      (column) => cellAt({ grid, position: { column, row: position.row } })?.printed ?? "",
    ),
  );
}

function columnLabel({
  grid,
  position,
  selection,
}: {
  grid: DataGrid;
  position: Position;
  selection: DataTableSelection;
}): string {
  return joinLabels(
    selection.columnHeaderRows.map(
      (row) => cellAt({ grid, position: { column: position.column, row } })?.printed ?? "",
    ),
  );
}

function findPositionProblem({
  grid,
  position,
  selection,
}: {
  grid: DataGrid;
  position: Position;
  selection: DataTableSelection;
}): string | null {
  const cell = cellAt({ grid, position });
  const at = `row ${position.row}, column ${position.column}`;

  if (!cell) {
    return `No cell at ${at}`;
  }

  if (
    selection.columnHeaderRows.includes(position.row) ||
    selection.rowHeaderColumns.includes(position.column)
  ) {
    return `The cell at ${at} is a header`;
  }

  if (cell.printed.length > MAX_EVIDENCE_CELL_LENGTH) {
    return `The cell at ${at} contains more than one short value`;
  }

  if (cell.merged) {
    return `The cell at ${at} is merged with others, so its value can't be told apart`;
  }

  return rowLabel({ grid, position, selection }) ? null : `The row of ${at} has no label`;
}

function findHeaderProblem({
  grid,
  selection,
}: {
  grid: DataGrid;
  selection: DataTableSelection;
}): string | null {
  const width = Math.max(0, ...grid.rows.map((row) => row.length));

  if (selection.rowHeaderColumns.length === 0) {
    return "No column labels the rows";
  }

  if (
    selection.columnHeaderRows.some((row) => row >= grid.rows.length) ||
    selection.rowHeaderColumns.some((column) => column >= width)
  ) {
    return "A header is outside the table";
  }

  return null;
}

function listObservationKeys({
  grid,
  selection,
}: {
  grid: DataGrid;
  selection: DataTableSelection;
}) {
  return selection.observations.map((position) => ({
    column: columnLabel({ grid, position, selection }),
    row: rowLabel({ grid, position, selection }),
  }));
}

function findSelectionProblems({
  grid,
  selection,
}: {
  grid: DataGrid;
  selection: DataTableSelection;
}): string[] {
  const header = findHeaderProblem({ grid, selection });

  if (header) {
    return [header];
  }

  if (selection.observations.length > MAX_OBSERVATIONS) {
    return [`More than ${MAX_OBSERVATIONS} observations`];
  }

  const keys = listObservationKeys({ grid, selection }).map(
    (key) => `${key.row}\u0000${key.column}`,
  );

  const repeated =
    keys.length === new Set(keys).size ? [] : ["Two observations share a row and column label"];

  return [
    ...repeated,
    ...selection.observations.flatMap(
      (position) => findPositionProblem({ grid, position, selection }) ?? [],
    ),
  ];
}

function toObservation({
  grid,
  index,
  isOneColumn,
  language,
  lettered,
  position,
  selection,
}: {
  grid: DataGrid;
  index: number;
  isOneColumn: boolean;
  language: string;
  lettered: boolean;
  position: Position;
  selection: DataTableSelection;
}): DataObservation {
  const cell = cellAt({ grid, position }) ?? {
    covered: false,
    machine: null,
    merged: false,
    printed: "",
  };

  const column = columnLabel({ grid, position, selection });

  return {
    column: isOneColumn ? null : column || null,
    id: `o${index + 1}`,
    printed: cell.printed,
    row: rowLabel({ grid, position, selection }),
    ...readPrintedValue({ categorical: selection.categorical, cell, language, lettered }),
  };
}

function printRow(row: readonly DataCell[]): string {
  return row
    .map((cell, index) => `c${index}=${cell.printed.slice(0, MAX_EVIDENCE_CELL_LENGTH)}`)
    .join(" | ");
}

function buildExcerpt({
  grid,
  selection,
}: {
  grid: DataGrid;
  selection: DataTableSelection;
}): string[] {
  const rows = [
    ...new Set([
      ...selection.columnHeaderRows,
      ...selection.observations.map((position) => position.row),
    ]),
  ];

  return rows
    .toSorted((first, second) => first - second)
    .flatMap((row) => (grid.rows[row] ? [`r${row}: ${printRow(grid.rows[row])}`] : []));
}

/**
 * Rebuilds every observation from the cell its selector names: the printed value comes from the
 * artifact, never from the reader. A selector that misses a cell, lands on a header or a merged cell,
 * or leaves fewer than two published values fails the whole table.
 */
export function replayDataTable({
  grids,
  language,
  selection,
}: {
  grids: readonly DataGrid[];
  language: string;
  selection: DataTableSelection;
}): { problems: string[]; table: null } | { problems: []; table: ReplayedTable } {
  const grid = grids[selection.table];

  if (!grid) {
    return { problems: [`No table ${selection.table}`], table: null };
  }

  const problems = findSelectionProblems({ grid, selection });

  if (problems.length > 0) {
    return { problems, table: null };
  }

  const isOneColumn = new Set(selection.observations.map((position) => position.column)).size === 1;

  const lettered = hasLetterCategories(
    selection.observations.map((position) => cellAt({ grid, position })?.printed ?? ""),
  );

  const observations = selection.observations.map((position, index) =>
    toObservation({ grid, index, isOneColumn, language, lettered, position, selection }),
  );

  if (observations.filter((observation) => observation.status === "value").length < MIN_VALUES) {
    return { problems: ["Fewer than two of the selected cells publish a value"], table: null };
  }

  const evidence = selection.observations
    .map((position, index) => {
      const observation = observations[index];

      const amount =
        typeof observation?.value === "number" ? ` (parsed: ${observation.value})` : "";

      return `Row ${position.row}, column ${position.column}: ${observation?.row} = ${observation?.printed}${amount}`;
    })
    .join("\n");

  return {
    problems: [],
    table: { evidence, excerpt: buildExcerpt({ grid, selection }), observations, selection },
  };
}
