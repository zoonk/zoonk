import { type Column, normalizeHeader, readHeader } from "./column-words";
import { isWholeName } from "./person-name";

export type Rows = readonly (readonly string[])[];

type Reads = {
  /** What stands under a header and never in one, such as a day or an address. */
  isValue: (cell: string) => boolean;
  /** Whether a cell is the name of a column, beside the ones about people. */
  isWord?: (cell: string) => boolean;
};

/** `above` is the names of the columns, the title over a group of them first. Empty when nothing names any. */
export type CutRows = { above: Rows; people: Rows };

const ROWS_TO_LOOK = 12;
const ROWS_TO_COMPARE = 20;
const MOST = 0.6;
const LETTERS = /\p{L}/u;
const WHO: ReadonlySet<Column | null> = new Set(["email", "familyName", "givenName", "name"]);

const ALSO_A_JOB: ReadonlySet<string> = new Set(
  [
    "employee",
    "worker",
    "staff member",
    "staff",
    "crew",
    "team member",
    "employees",
    "person",
    "mitarbeiter",
    "empleado",
    "trabajador",
    "salarié",
    "employé",
    "collaborateur",
    "dipendente",
    "pracownik",
    "funcionário",
    "colaborador",
    "çalışan",
    "personel",
  ].map((word) => normalizeHeader(word)),
);

function isFilled(cell: string): boolean {
  return cell.trim() !== "";
}

export function shareOf(cells: readonly string[], test: (cell: string) => boolean): number {
  const filled = cells.filter((cell) => isFilled(cell));

  return filled.length === 0
    ? 0
    : filled.filter((cell) => test(cell.trim())).length / filled.length;
}

export function columnOf(rows: Rows, index: number): string[] {
  return rows.map((row) => row[index] ?? "");
}

function isAboutWho(cell: string): boolean {
  return WHO.has(readHeader(cell));
}

/** One word that can only be over names is enough, whatever the company calls the rest of its columns. */
function isNamed(
  rows: Rows,
  { index, isWord }: { index: number; isWord: (cell: string) => boolean },
) {
  const row = rows[index] ?? [];
  const filled = row.filter((cell) => isFilled(cell));

  if (row.some((cell) => cell.includes("@"))) {
    return false;
  }

  if (
    filled.length > 0 &&
    filled.every((cell) => isWord(cell)) &&
    (filled.length > 1 || isAboutWho(filled[0] ?? ""))
  ) {
    return true;
  }

  const below = rows.slice(index + 1, index + 1 + ROWS_TO_COMPARE);

  return row.some((cell, column) => {
    const under = columnOf(below, column);

    // Somebody can work in "Mail", or as a "Worker".
    if (readHeader(cell) === "email") {
      return shareOf(under, (text) => text.includes("@")) >= MOST;
    }

    return (
      isAboutWho(cell) &&
      (!ALSO_A_JOB.has(normalizeHeader(cell)) || shareOf(under, isWholeName) >= MOST)
    );
  });
}

/** The columns with a label here and days, addresses or ticks under it. */
function listLabels(
  rows: Rows,
  { index, isValue }: { index: number; isValue: Reads["isValue"] },
): number[] {
  const below = rows.slice(index + 1, index + 1 + ROWS_TO_COMPARE);

  return (rows[index] ?? []).flatMap((cell, column) =>
    LETTERS.test(cell) &&
    !isValue(cell) &&
    shareOf(columnOf(below, column), (under) => isValue(under)) >= MOST
      ? [column]
      : [],
  );
}

/** For a sheet that names no column of people: labels over days, with nobody's name beside them. */
function isLabelled(
  rows: Rows,
  { index, isValue }: { index: number; isValue: Reads["isValue"] },
): boolean {
  const row = rows[index] ?? [];
  const labels = listLabels(rows, { index, isValue });
  const others = row.filter((cell, column) => isFilled(cell) && !labels.includes(column));

  const hasNames = rows
    .slice(index + 1)
    .some((under) => under.some((cell, column) => !labels.includes(column) && LETTERS.test(cell)));

  // One label alone, beside a name, is as likely what somebody typed for want of a day.
  return (
    labels.length > 0 &&
    hasNames &&
    !row.some((cell) => isValue(cell)) &&
    (labels.length > 1 || others.length === 0)
  );
}

function findHeader(rows: Rows, { isValue, isWord }: Required<Reads>): number {
  const top = rows.slice(0, ROWS_TO_LOOK);
  const isOver = (index: number) => isNamed(rows, { index, isWord });
  const first = top.findIndex((_, index) => isOver(index));
  // Two rows of names can stand together. Further down, it's a page that repeats them.
  const after = top.findIndex((_, index) => index > first && !isOver(index));
  const named = after === -1 ? top.length - 1 : after - 1;

  if (first === -1) {
    return top.findIndex((_, index) => isLabelled(rows, { index, isValue }));
  }

  const next = rows[named + 1] ?? [];

  const hasNobody = (rows[named] ?? []).every(
    (cell, column) => !isAboutWho(cell) || !isFilled(next[column] ?? ""),
  );

  // "Name" over two rows, with "Mandatory" beside it over "First aid" and "Fire safety".
  return hasNobody && listLabels(rows, { index: named + 1, isValue }).length > 0
    ? named + 1
    : named;
}

/** "Lakeside, training log 2025" on top is a title of the whole sheet, and names no column. */
function isTitle(row: readonly string[]): boolean {
  return (
    row.findIndex((cell) => isFilled(cell)) === 0 &&
    row.filter((cell) => isFilled(cell)).length === 1
  );
}

function toKey(row: readonly string[]): string {
  return row.map((cell) => normalizeHeader(cell)).join("|");
}

/** Rows above the names of the columns are nobody, and neither are those names, wherever a page repeats them. */
export function cutHeader(rows: Rows, { isValue, isWord = () => false }: Reads): CutRows {
  const isKnown = (cell: string) => readHeader(cell) !== null || isWord(cell);
  const filled = rows.filter((row) => row.some((cell) => isFilled(cell)));
  const header = findHeader(filled, { isValue, isWord: isKnown });

  if (header === -1) {
    return { above: [], people: filled };
  }

  const above = filled
    .slice(0, header + 1)
    .filter((row, index) => index === header || !isTitle(row));

  const names = new Set(above.map((row) => toKey(row)));

  const isRepeated = (row: readonly string[]) =>
    names.has(toKey(row)) ||
    (row.filter((cell) => isFilled(cell)).every((cell) => isKnown(cell)) &&
      row.some((cell) => isAboutWho(cell)));

  return { above, people: filled.slice(header + 1).filter((row) => !isRepeated(row)) };
}
