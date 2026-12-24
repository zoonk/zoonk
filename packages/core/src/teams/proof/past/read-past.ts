import { normalizeHeader, readHeader } from "../../joining/list/column-words";
import { type Rows, matchColumns } from "../../joining/list/match-columns";
import { findDateOrder, readDate, readPeople } from "../../joining/list/read-people";
import { PAST_WORDS, type PastColumn } from "./past-words";

export type PastLine = {
  /** `YYYY-MM-DD`. Null when the line has no day we can read. */
  doneOn: string | null;
  email: string | null;
  name: string;
  number: string | null;
  row: number;
  teacher: string | null;
  /** What the list calls the training. Null when the whole list is about one. */
  training: string | null;
  validUntil: string | null;
};

const PAST_COLUMNS: readonly PastColumn[] = ["doneOn", "teacher", "training", "validUntil"];
const HEADERS_IN_FIRST = 12;
const MAX_TITLE = 200;

const BY_WORD: ReadonlyMap<string, PastColumn> = new Map(
  PAST_COLUMNS.flatMap((column) =>
    PAST_WORDS[column].map((word): [string, PastColumn] => [normalizeHeader(word), column]),
  ),
);

function readPastHeader(text: string): PastColumn | null {
  const parts = [text, ...text.split(/[/|()\n]| - /u)];
  const found = parts.map((part) => BY_WORD.get(normalizeHeader(part)));
  return found.find((column) => column !== undefined) ?? null;
}

type PastColumns = Partial<Record<PastColumn, number>>;

/** The row that names the most of what we look for, among the first ones. */
function findHeader(rows: Rows): { columns: PastColumns; index: number } {
  const [best] = rows
    .slice(0, HEADERS_IN_FIRST)
    .map((row, index) => ({
      columns: Object.fromEntries(
        row
          .flatMap((cell, place): [PastColumn, number][] => {
            const column = readPastHeader(cell);
            return column ? [[column, place]] : [];
          })
          // The first to name a column wins.
          .toReversed(),
      ),
      index,
    }))
    .toSorted((a, b) => Object.keys(b.columns).length - Object.keys(a.columns).length);

  return best && Object.keys(best.columns).length > 0 ? best : { columns: {}, index: -1 };
}

/**
 * The rows under the header, which says only what's about people: beside a training and its day, one column with
 * names is a header too.
 */
function keepWhoColumns(rows: Rows, header: number): Rows {
  const named = rows[header]?.map((cell) =>
    readHeader(cell) && !readPastHeader(cell) ? cell : "",
  );

  return named ? [named, ...rows.slice(header + 1)] : rows;
}

/**
 * Every line of a list of past training, as code reads it: who, what, when and until when. Null when no column
 * names people.
 */
export function readPast(rows: Rows, { country }: { country: string }): PastLine[] | null {
  const { columns, index: header } = findHeader(rows);
  const matched = matchColumns(keepWhoColumns(rows, header));

  if (!matched) {
    return null;
  }

  // A list's own day isn't somebody's first day at work, whatever the importer of people makes of it.
  const { firstDay: _, ...who } = matched.columns;
  const people = readPeople({ columns: who, people: matched.people }, { country });

  const cell = (row: readonly string[] | undefined, column: PastColumn) => {
    const index = columns[column];
    const text = index === undefined ? "" : (row?.[index] ?? "").replaceAll(/\s+/gu, " ").trim();
    return text === "" ? null : text.slice(0, MAX_TITLE);
  };

  const order = findDateOrder(
    matched.people.flatMap((row) => [cell(row, "doneOn"), cell(row, "validUntil")]),
    country,
  );

  return people.map(({ email, name, number, row: index }) => {
    const row = matched.people[index];

    return {
      doneOn: readDate(cell(row, "doneOn"), order),
      email,
      name,
      number,
      row: index,
      teacher: cell(row, "teacher"),
      training: cell(row, "training"),
      validUntil: readDate(cell(row, "validUntil"), order),
    };
  });
}
