import { normalizeHeader, readHeader } from "../../joining/list/column-words";
import { type Rows, matchColumns } from "../../joining/list/match-columns";
import { findDateOrder, readDate, readPeople } from "../../joining/list/read-people";
import { PAST_WORDS, type PastColumn } from "./past-words";

export type PastLine = {
  doneOn: string | null;
  email: string | null;
  name: string;
  number: string | null;
  row: number;
  teacher: string | null;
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
          .toReversed(),
      ),
      index,
    }))
    .toSorted((a, b) => Object.keys(b.columns).length - Object.keys(a.columns).length);

  return best && Object.keys(best.columns).length > 0 ? best : { columns: {}, index: -1 };
}

/** Only what's about people: beside a training and its day, one column with names is a header too. */
function keepWhoColumns(rows: Rows, header: number): Rows {
  const named = rows[header]?.map((cell) =>
    readHeader(cell) && !readPastHeader(cell) ? cell : "",
  );

  return named ? [named, ...rows.slice(header + 1)] : rows;
}

const MOST = 0.6;
const LETTERS = /\p{L}/u;

/**
 * For a list with nothing over it: the first column of dates is when, a second one is until when, and the
 * first words that aren't about who somebody is are the training.
 */
function guessColumns(people: Rows, { country, who }: { country: string; who: Set<number> }) {
  const width = Math.max(0, ...people.map((row) => row.length));
  const free = Array.from({ length: width }, (_, index) => index).filter((at) => !who.has(at));

  const holds = (index: number, test: (cell: string) => boolean) => {
    const cells = people.map((row) => row[index]?.trim() ?? "").filter((cell) => cell !== "");
    return cells.length > 0 && cells.filter((cell) => test(cell)).length / cells.length >= MOST;
  };

  const [doneOn, validUntil] = free.filter((index) => {
    const order = findDateOrder(
      people.map((row) => row[index] ?? null),
      country,
    );

    return holds(index, (cell) => readDate(cell, order) !== null);
  });

  const training = free.find(
    (index) =>
      index !== doneOn && index !== validUntil && holds(index, (cell) => LETTERS.test(cell)),
  );

  return { doneOn, training, validUntil };
}

/** A day that hasn't come is no day anybody took it, such as one with a wrong year: it's left blank. */
export function readPast(
  rows: Rows,
  { country, today }: { country: string; today: string },
): PastLine[] | null {
  const { columns: named, index: header } = findHeader(rows);
  const matched = matchColumns(keepWhoColumns(rows, header));

  if (!matched) {
    return null;
  }

  // A list's own day isn't somebody's first day at work, whatever the importer of people makes of it.
  const { firstDay: _day, team: _team, ...who } = matched.columns;
  const people = readPeople({ columns: who, people: matched.people }, { country });

  const columns: PastColumns =
    header === -1
      ? guessColumns(matched.people, { country, who: new Set(Object.values(who)) })
      : named;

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
    const doneOn = readDate(cell(row, "doneOn"), order);

    return {
      doneOn: doneOn && doneOn <= today ? doneOn : null,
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
