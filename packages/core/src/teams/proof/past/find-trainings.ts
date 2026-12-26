import { normalizeHeader, readHeader } from "../../joining/list/column-words";
import { type CutRows, type Rows, columnOf, shareOf } from "../../joining/list/cut-header";
import { isWholeName } from "../../joining/list/person-name";
import { type DateOrder } from "../../joining/list/read-date";
import { OTHER_DAYS } from "./cell-words";
import { isTrainingsHeader, readNamed } from "./named-trainings";
import { isBirthHeader, isSignatureHeader } from "./other-columns";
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
  /** Where each cell names the trainings of one person, and the day of each. */
  namedAt?: number;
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

/** Under "Trainings", and never under one's own name: "First aid" over "3/5/25 (late)" is one training and a note. */
function namesTrainings(
  label: string,
  { cells, order }: { cells: readonly string[]; order: DateOrder },
) {
  return (
    isTrainingsHeader(label) &&
    cells.some((cell) => readNamed(cell, order).some(({ doneOn }) => doneOn !== null))
  );
}

/** The one day the title over a list says, when it says one: "Safety talk, January 12, 2026". */
function findDayOver(over: Rows, order: DateOrder): string | null {
  const days = new Set(over.flat().flatMap((cell) => findDay(cell, order) ?? []));
  const [day] = days;
  return days.size === 1 ? (day ?? null) : null;
}

type Found = {
  /** Where an "x" says who was there. */
  signedAt?: number;
  trainings: TrainingColumns[];
  unread: string[];
  whole: TrainingColumns;
};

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

type Facts = {
  order: DateOrder;
  /** The rows over the people, a title over the names of the columns included. */
  over: Rows;
  used: ReadonlySet<number>;
};

/** One column with a name over it, put where it belongs. */
function placeColumn(
  found: Found,
  {
    at,
    group,
    label,
    order,
    people,
  }: { at: number; group: string | null; label: string; order: DateOrder; people: Rows },
): void {
  const cells = columnOf(people, at);
  const past = readPastHeader(label);
  const isTicked = (other: number) => !holdsDays(columnOf(people, other), order);

  // "Unterweisung" over days is one training and when, and over names it's which one.
  const isItsOwnDays =
    past?.column === "training" && holdsDays(cells, order) && holdsTraining(cells, order);

  if (isBirthHeader(label)) {
    found.unread.push(label);
  } else if (isSignatureHeader(label) && holdsTraining(cells, order)) {
    found.signedAt ??= at;
  } else if (namesTrainings(label, { cells, order })) {
    found.trainings.push({ day: null, isOfSheet: true, namedAt: at, title: null });
  } else if (past && !isItsOwnDays) {
    placeFact(found, { at, column: past.column, isTicked, title: past.title ?? group });
  } else if (!NOT_TRAININGS.has(normalizeHeader(label)) && holdsTraining(cells, order)) {
    const title = LETTERS.test(label) ? label : group;
    found.trainings.push({ day: findDay(label, order), doneOn: at, isOfSheet: true, title });
  } else {
    found.unread.push(label);
  }
}

function findInSheet(
  { above, people }: CutRows,
  { order, over, used }: Facts,
): Omit<Found, "whole"> {
  const whole: TrainingColumns = { day: null, isOfSheet: false, title: null };
  const found: Found = { trainings: [], unread: [], whole };

  for (let at = 0; at < getWidth([...above, ...people]); at += 1) {
    const { group, label } = readLabel(above, at);

    if (label && !used.has(at)) {
      placeColumn(found, { at, group, label, order, people });
    }
  }

  const { signedAt, trainings, unread } = found;

  if (whole.training === undefined && trainings.length > 0) {
    const { doneOn: dayAt, teacher } = whole;
    return { trainings: trainings.map((one) => ({ dayAt, teacher, ...one })), unread };
  }

  if (whole.doneOn !== undefined || whole.validUntil !== undefined) {
    return { trainings: [whole], unread };
  }

  // A list with nothing but who signed is of one training, on the day its title says or somebody gives.
  return signedAt === undefined
    ? { trainings: [], unread }
    : {
        trainings: [{ ...whole, day: findDayOver(over, order), doneOn: signedAt, isOfSheet: true }],
        unread,
      };
}

/**
 * For a list with nothing over it: the first column of days is when, a second one is until when, and the first words
 * that aren't about who somebody is are the training.
 */
function guessColumns(
  people: Rows,
  { order, used }: Pick<Facts, "order" | "used">,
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
  facts: Facts,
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
