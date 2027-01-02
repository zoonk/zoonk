import { alignRows } from "../../joining/list/align-rows";
import { type Column, normalizeHeader, readHeader } from "../../joining/list/column-words";
import { type CutRows, type Rows, cutHeader } from "../../joining/list/cut-header";
import { isEmail, matchColumns } from "../../joining/list/match-columns";
import { type DateOrder, findDateOrder } from "../../joining/list/read-date";
import { readPeople } from "../../joining/list/read-people";
import { type Sheet } from "../../joining/list/read-rows";
import { isUnnamedSheet } from "../../joining/list/sheet-name";
import { keepTrueDays } from "../_utils/true-days";
import { type TrainingColumns, findTrainings, turnSheet } from "./find-trainings";
import { readNamed } from "./named-trainings";
import { readPastHeader } from "./past-header";
import { type PastCell, findDay, readEnd, readPastCell } from "./read-cell";

export type PastLine = {
  doneOn: string | null;
  email: string | null;
  /** Whether the list says they took it, even with no day we can read. */
  isTaken: boolean;
  name: string;
  number: string | null;
  teacher: string | null;
  training: string | null;
  /** What stands where its day would, and doesn't say they took it. */
  unclear: string | null;
  validUntil: string | null;
};

/** Its lines are empty when it has people and no days. `unread` is the names of the columns that held nothing about a training. */
export type PastList = { lines: PastLine[]; unread: string[] };

const MAX_TITLE = 200;

function clean(text: string | undefined): string | null {
  const value = (text ?? "").replaceAll(/\s+/gu, " ").trim().slice(0, MAX_TITLE);
  return value === "" ? null : value;
}

type Who = ReturnType<typeof readPeople>[number];

type Reading = { order: DateOrder; taught: string | null; today: string };

type ReadDays = Pick<PastLine, "doneOn" | "isTaken" | "unclear" | "validUntil">;

function readTickedOn(
  beside: string | null,
  { columns, order }: { columns: TrainingColumns; order: DateOrder },
): string | null {
  return (beside && findDay(beside, order)) || columns.day;
}

/** "2 years" says it ends, and not on which day. Kept without it, the record would be good forever. */
function isEndUnread(end: string | null): boolean {
  return end !== null && /\d/u.test(end);
}

function readUntil(
  end: string | null,
  { order, read }: { order: DateOrder; read: PastCell | null },
): string | null {
  return (end && readEnd(end, order)) || (read?.validUntil ?? null);
}

/** Null when the list has nothing to say of this person and this training. */
function readDays(
  cell: (at: number | undefined) => string | null,
  { columns, order, today }: Omit<Reading, "taught"> & { columns: TrainingColumns },
): ReadDays | null {
  const written = cell(columns.doneOn);
  const end = cell(columns.validUntil);
  const read = written ? readPastCell(written, order) : null;
  const validUntil = readUntil(end, { order, read });
  const isTaken = read ? read.isTaken : written === null && validUntil !== null;

  // Of a sheet with a column for each training, "no" and an empty cell are one they didn't take.
  if (columns.isOfSheet && !isTaken && (read !== null || written === null)) {
    return null;
  }

  const doneOn =
    read?.doneOn ?? (read?.isTaken ? readTickedOn(cell(columns.dayAt), { columns, order }) : null);

  if (!validUntil && isEndUnread(end)) {
    return { doneOn: null, isTaken: false, unclear: end, validUntil: null };
  }

  const isPast = isTaken && (doneOn === null || doneOn <= today);

  return {
    ...keepTrueDays({ doneOn, validUntil }, today),
    isTaken: isPast,
    unclear: isPast ? null : written,
  };
}

/** One for each training a cell names. */
function toNamedLines(
  row: readonly string[],
  { namedAt, order, today, who }: Pick<Reading, "order" | "today"> & { namedAt: number; who: Who },
): PastLine[] {
  return readNamed(row[namedAt] ?? "", order).map(({ doneOn, title, validUntil, isTaken }) => {
    const isPast = isTaken && (doneOn === null || doneOn <= today);

    return {
      ...keepTrueDays({ doneOn, validUntil }, today),
      email: who.email,
      isTaken: isPast,
      name: who.name,
      number: who.number,
      teacher: null,
      training: clean(title),
      unclear: isPast ? null : doneOn,
    };
  });
}

function toLine(
  row: readonly string[],
  { columns, who, ...reading }: Reading & { columns: TrainingColumns; who: Who },
): PastLine | null {
  const cell = (at: number | undefined) => (at === undefined ? null : clean(row[at]));
  const days = readDays(cell, { ...reading, columns });

  return (
    days && {
      ...days,
      email: who.email,
      name: who.name,
      number: who.number,
      teacher: cell(columns.teacher),
      training: columns.title ?? cell(columns.training) ?? reading.taught,
    }
  );
}

/** Under somebody's name written once, the rows below it are theirs too. */
function repeatNames(
  people: Rows,
  { training, who }: { training: number | undefined; who: readonly number[] },
): Rows {
  if (training === undefined) {
    return people;
  }

  const rows: (readonly string[])[] = [];

  for (const row of people) {
    const above = rows.at(-1);
    const isTheirs = who.every((at) => !clean(row[at])) && clean(row[training]) !== null;

    rows.push(
      above && isTheirs
        ? Array.from({ length: Math.max(row.length, above.length) }, (_, at) =>
            who.includes(at) ? (above[at] ?? "") : (row[at] ?? ""),
          )
        : row,
    );
  }

  return rows;
}

/** Only what's about people: "Issued by" is over a training, and so is "Date". */
function keepWho({ above, people }: CutRows): CutRows {
  return {
    above: above.map((row) =>
      row.map((cell) => (readHeader(cell) && !readPastHeader(cell) ? cell : "")),
    ),
    people,
  };
}

function cutPast(rows: Rows, order: DateOrder): CutRows {
  const cut = cutHeader(rows, {
    isValue: (cell) =>
      isEmail(cell.trim()) || (cell.trim() !== "" && readPastCell(cell, order) !== null),
    isWord: (cell) => readPastHeader(cell) !== null,
  });

  return cut.above.length > 0
    ? turnSheet(cut, order)
    : {
        ...cut,
        people: alignRows(cut.people, { isAnchor: (cell) => findDay(cell, order) !== null }),
      };
}

function readSheet(
  { name, rows }: Sheet,
  { country, isOnly, today }: { country: string; isOnly: boolean; today: string },
): PastList | null {
  const order = findDateOrder(rows.flat(), country);
  const cut = cutPast(rows, order);
  const matched = matchColumns(keepWho(cut));

  if (!matched) {
    return null;
  }

  // A list's own day isn't somebody's first day at work, whatever the importer of people makes of it.
  const { firstDay: _day, team: _team, ...who } = matched.columns;
  const used: Partial<Record<Column, number>> = cut.above.length > 0 ? matched.columns : who;
  const places = Object.values(who);

  const isPerson = new Set(cut.people);

  const { trainings, unread } = findTrainings(cut, {
    order,
    over: rows.filter((row) => !isPerson.has(row)),
    used: new Set(Object.values(used)),
  });

  if (trainings.length === 0) {
    return { lines: [], unread: [] };
  }

  const training = trainings[0]?.training;
  const people = repeatNames(matched.people, { training, who: places });
  const taught = isOnly || isUnnamedSheet(name) ? null : name;

  const lines = readPeople({ columns: who, people }, { country, today: new Date(today) }).flatMap(
    (person) =>
      trainings.flatMap((columns) => {
        const row = people[person.row] ?? [];
        const { namedAt } = columns;

        return namedAt === undefined
          ? (toLine(row, { columns, order, taught, today, who: person }) ?? [])
          : toNamedLines(row, { namedAt, order, today, who: person });
      }),
  );

  return { lines, unread };
}

export function readPast(
  sheets: readonly Sheet[],
  { country, today }: { country: string; today: string },
): PastList | null {
  const isOnly = sheets.filter(({ isAside }) => !isAside).length <= 1;

  const each = sheets.map((sheet) => ({
    list: readSheet(sheet, { country, isOnly, today }),
    sheet,
  }));

  const read = each.flatMap(({ list }) => list ?? []);

  // A sheet with no training on it is told apart by its name, as a column is.
  const unused = each.flatMap(({ list, sheet: { name } }) =>
    name && !isOnly && !list?.lines.length ? [name] : [],
  );

  return read.length > 0
    ? {
        lines: read.flatMap(({ lines }) => lines),
        unread: [
          ...new Map(
            [...read.flatMap(({ unread }) => unread), ...unused].map((label) => [
              normalizeHeader(label),
              label,
            ]),
          ).values(),
        ],
      }
    : null;
}
