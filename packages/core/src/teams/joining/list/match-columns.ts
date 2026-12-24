import { type Column, readHeader } from "./column-words";

/** A list's rows as text, whatever file they came from. */
export type Rows = readonly (readonly string[])[];

export type MatchedColumns = {
  /** Where each column is. */
  columns: Partial<Record<Column, number>>;
  /** The rows under every header. */
  people: Rows;
};

const HEADERS_IN_FIRST = 12;
const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/u;
const EMAIL_INSIDE = /[^\s@<>,;]+@[^\s@<>,;]+\.[^\s@<>,;]+/u;
const NUMBER_AT_WORK = /^[A-Z]{0,4}[-\s]?\d{2,10}$/iu;
const HAS_DATE = /^\d{1,4}[-/.]\d{1,2}[-/.]\d{1,4}$/u;
const LETTERS = /\p{L}/u;

function isEmpty(row: readonly string[]): boolean {
  return row.every((cell) => cell.trim() === "");
}

function readRow(row: readonly string[]): [Column, number][] {
  return row.flatMap((cell, index): [Column, number][] => {
    const column = readHeader(cell);
    return column ? [[column, index]] : [];
  });
}

/** Whether a row names columns: two of them, or one in a list that has just one. */
function isHeader(row: readonly string[]): boolean {
  const filled = row.filter((cell) => cell.trim() !== "").length;
  const named = readRow(row).length;
  return named >= 2 || (named === 1 && filled === 1);
}

function share(cells: readonly string[], test: (cell: string) => boolean): number {
  const filled = cells.filter((cell) => cell.trim() !== "");

  return filled.length === 0
    ? 0
    : filled.filter((cell) => test(cell.trim())).length / filled.length;
}

const MOST = 0.6;

/** Digits tell a code from a name, except in an address beside it: "Nina Park, nina2@finch.example". */
function isWhoSomebodyIs(cell: string): boolean {
  const { email, name } = splitAddress(cell);
  return (email !== null || LETTERS.test(name)) && !/\d/u.test(name);
}

/** What a column holds by what's in it, when nothing over it says. */
function readContent(cells: readonly string[]): Column | null {
  const distinct = new Set(cells.filter((cell) => cell.trim() !== "")).size;

  if (share(cells, (cell) => EMAIL.test(cell)) >= MOST) {
    return "email";
  }

  if (share(cells, (cell) => HAS_DATE.test(cell)) >= MOST) {
    return "firstDay";
  }

  if (distinct > cells.length * MOST && share(cells, (cell) => NUMBER_AT_WORK.test(cell)) >= MOST) {
    return "number";
  }

  const hasNames = share(cells, isWhoSomebodyIs) >= MOST;

  if (!hasNames) {
    return null;
  }

  return distinct > cells.length * MOST || cells.length <= 2 ? "name" : "team";
}

function columnOf(rows: Rows, index: number): string[] {
  return rows.map((row) => row[index] ?? "");
}

function toColumns(found: readonly [Column, number][]): Partial<Record<Column, number>> {
  // The first one wins: a list with two emails has the work one first more often than not.
  return Object.fromEntries(found.toReversed());
}

/** The first to name a column, and the first name a column gets, win. */
function nameColumns(found: readonly [Column, number][]): Partial<Record<Column, number>> {
  const byIndex = new Map(found.toReversed().map(([column, index]) => [index, column]));

  return toColumns(found.filter(([column, index]) => byIndex.get(index) === column));
}

function hasSomebody(columns: Partial<Record<Column, number>>): boolean {
  return [columns.name, columns.givenName, columns.familyName, columns.email].some(
    (index) => index !== undefined,
  );
}

function addByContent(columns: Partial<Record<Column, number>>, people: Rows) {
  const width = Math.max(0, ...people.map((row) => row.length));
  const used = new Set(Object.values(columns));

  // A list of one column holds names, addresses or both in a line, and a name is read out of any of them.
  if (width === 1 && used.size === 0) {
    return share(columnOf(people, 0), isWhoSomebodyIs) >= MOST ? { name: 0 } : {};
  }

  const found = Array.from({ length: width }, (_, index) => index)
    .filter((index) => !used.has(index))
    .flatMap((index): [Column, number][] => {
      const column = readContent(columnOf(people, index));
      return column ? [[column, index]] : [];
    });

  const isNamed = columns.givenName !== undefined || columns.familyName !== undefined;

  const missing = found.filter(
    ([column]) => columns[column] === undefined && !(column === "name" && isNamed),
  );

  return { ...toColumns(missing), ...columns };
}

/**
 * Which column is what: by the names over them, in our ten languages and in as many rows of headers as there are,
 * then by what's in the ones nobody named. Null when no column has names or emails.
 */
export function matchColumns(rows: Rows): MatchedColumns | null {
  const filled = rows.filter((row) => !isEmpty(row));
  const lastHeader = filled.slice(0, HEADERS_IN_FIRST).findLastIndex((row) => isHeader(row));
  const people = filled.slice(lastHeader + 1).filter((row) => !isHeader(row));

  const headers = filled.slice(0, lastHeader + 1).toReversed();

  // The row nearest the people says it best, and one above it fills what that leaves out.
  const named = nameColumns(headers.flatMap((row) => readRow(row)));

  // With a header, only who somebody is may be guessed: a column named "Salary" is nobody's team.
  const columns = lastHeader === -1 || !hasSomebody(named) ? addByContent(named, people) : named;

  return hasSomebody(columns) && people.length > 0 ? { columns, people } : null;
}

/** "Nina Park <nina@finch.example>", as an email program copies it. */
export function splitAddress(text: string): { email: string | null; name: string } {
  const email = EMAIL_INSIDE.exec(text)?.[0] ?? null;

  return {
    email,
    name: email
      ? text
          .replace(email, " ")
          .replaceAll(/[<>"(),;]+/gu, " ")
          .trim()
      : text.trim(),
  };
}

export function isEmail(text: string): boolean {
  return EMAIL.test(text);
}
