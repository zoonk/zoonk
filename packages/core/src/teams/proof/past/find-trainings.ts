import { normalizeHeader, readHeader } from "../../joining/list/column-words";
import { type CutRows, type Rows, columnOf, shareOf } from "../../joining/list/cut-header";
import { isWholeName } from "../../joining/list/person-name";
import { type DateOrder } from "../../joining/list/read-people";
import { OTHER_DAYS } from "./cell-words";
import { type PastHeader, readPastHeader } from "./past-header";
import { findDay, readPastCell } from "./read-cell";

/** Where one training's facts are. `isOfSheet` has a column of its own, and `title` is what stands over it. */
export type TrainingColumns = {
  /** The day a tick under it stands for, when the name over it says one. */
  day: string | null;
  /** Where the day of a tick is, in a column of its own. */
  dayAt?: number;
  doneOn?: number;
  isOfSheet: boolean;
  teacher?: number;
  title: string | null;
  training?: number;
  validUntil?: number;
};

const MOST = 0.6;
const LETTERS = /\p{L}/u;
const NOT_TRAININGS: ReadonlySet<string> = new Set(OTHER_DAYS.map((word) => normalizeHeader(word)));

function getWidth(rows: Rows): number {
  return Math.max(0, ...rows.map((row) => row.length));
}

/** The name right over a column, and the one over a group of them: "Date" under "First aid". */
function readLabel(above: Rows, at: number): { group: string | null; label: string | null } {
  const rows = above.toReversed();
  const own = rows.findIndex((row) => (row[at] ?? "").trim() !== "");

  const group = rows
    .slice(own + 1)
    .map((row) => row.slice(0, at + 1).findLast((cell) => cell.trim() !== ""))
    .find((cell) => cell !== undefined);

  return {
    group: group !== undefined && !readHeader(group) ? group.trim() : null,
    label: own === -1 ? null : (rows[own]?.[at]?.trim() ?? null),
  };
}

function holdsDays(cells: readonly string[], order: DateOrder): boolean {
  return cells.some((cell) => findDay(cell, order) !== null);
}

function holdsTraining(cells: readonly string[], order: DateOrder): boolean {
  return (
    shareOf(cells, (cell) => readPastCell(cell, order) !== null) >= MOST &&
    cells.some((cell) => readPastCell(cell, order)?.isTaken)
  );
}

type Found = { trainings: TrainingColumns[]; unread: string[]; whole: TrainingColumns };

/** "Date" or "Expires" is of the training it names or stands under, of the one before it, or of the whole list. */
function placeFact(
  { trainings, whole }: Found,
  { at, column, isTicked, title }: PastHeader & { at: number; isTicked: (at: number) => boolean },
): void {
  const named = title === null ? undefined : trainings.find((one) => one.title === title);
  const last = trainings.at(-1);

  if (column === "training") {
    whole.training ??= at;
  } else if (named) {
    named[column] ??= at;
  } else if (title !== null) {
    trainings.push({ [column]: at, day: null, isOfSheet: true, title });
  } else if (last && column === "validUntil") {
    last.validUntil ??= at;
  } else if (last && column === "doneOn") {
    last.dayAt ??= isTicked(last.doneOn ?? at) ? at : undefined;
  } else {
    whole[column] ??= at;
  }
}

function findInSheet(
  { above, people }: CutRows,
  { order, used }: { order: DateOrder; used: ReadonlySet<number> },
): Omit<Found, "whole"> {
  const whole: TrainingColumns = { day: null, isOfSheet: false, title: null };
  const found: Found = { trainings: [], unread: [], whole };
  const isTicked = (at: number) => !holdsDays(columnOf(people, at), order);

  for (let at = 0; at < getWidth([...above, ...people]); at += 1) {
    const { group, label } = readLabel(above, at);
    const past = label && !used.has(at) ? readPastHeader(label) : null;

    if (past) {
      placeFact(found, { at, column: past.column, isTicked, title: past.title ?? group });
    } else if (label && !used.has(at)) {
      const isTraining =
        !NOT_TRAININGS.has(normalizeHeader(label)) && holdsTraining(columnOf(people, at), order);

      const title = LETTERS.test(label) ? label : group;

      if (isTraining) {
        found.trainings.push({ day: findDay(label, order), doneOn: at, isOfSheet: true, title });
      } else {
        found.unread.push(label);
      }
    }
  }

  const { trainings, unread } = found;

  if (whole.training === undefined && trainings.length > 0) {
    const { doneOn: dayAt, teacher } = whole;
    return { trainings: trainings.map((one) => ({ dayAt, teacher, ...one })), unread };
  }

  const hasDays = whole.doneOn !== undefined || whole.validUntil !== undefined;
  return { trainings: hasDays ? [whole] : [], unread };
}

/**
 * For a list with nothing over it: the first column of days is when, a second one is until when, and the first words
 * that aren't about who somebody is are the training.
 */
function guessColumns(
  people: Rows,
  { order, used }: { order: DateOrder; used: ReadonlySet<number> },
): TrainingColumns {
  const free = Array.from({ length: getWidth(people) }, (_, at) => at).filter(
    (at) => !used.has(at),
  );

  const [doneOn, validUntil] = free.filter(
    (at) => shareOf(columnOf(people, at), (cell) => findDay(cell, order) !== null) >= MOST,
  );

  const training = free.find(
    (at) =>
      at !== doneOn &&
      at !== validUntil &&
      shareOf(columnOf(people, at), (cell) => LETTERS.test(cell)) >= MOST,
  );

  return { day: null, doneOn, isOfSheet: false, title: null, training, validUntil };
}

export function findTrainings(
  cut: CutRows,
  facts: { order: DateOrder; used: ReadonlySet<number> },
): { trainings: TrainingColumns[]; unread: string[] } {
  return cut.above.length > 0
    ? findInSheet(cut, facts)
    : { trainings: [guessColumns(cut.people, facts)], unread: [] };
}

/** A sheet with the trainings down its side and people across its top, turned so people are the rows. */
export function turnSheet(cut: CutRows, order: DateOrder): CutRows {
  const names = cut.above.at(-1) ?? [];
  const side = names.findIndex((cell) => cell.trim() !== "");
  const across = names.flatMap((cell, at) => (at > side && isWholeName(cell) ? [at] : []));

  const isAcross =
    readPastHeader(names[side] ?? "")?.column === "training" &&
    !names.some((cell) => readHeader(cell)) &&
    across.length > 1 &&
    across.every((at) => holdsTraining(columnOf(cut.people, at), order));

  return isAcross
    ? {
        above: [["Name", ...columnOf(cut.people, side)]],
        people: across.map((at) => [names[at] ?? "", ...columnOf(cut.people, at)]),
      }
    : cut;
}
