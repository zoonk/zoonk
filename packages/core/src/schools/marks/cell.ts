import { type Scale } from "../places/place-schema";
import { type MarkValue, isMarked, markFromPoints } from "../places/scale-values";
import { type TermResult, addUpMarks } from "../places/term-result";

/**
 * Where a column's marks come from. `handIn` is work a teacher reads and then marks. A `skill` is an official
 * one and a `habit` is of how a student works: each has its own level, and neither adds up with anything.
 */
export const COLUMN_KINDS = ["byHand", "habit", "handIn", "homework", "skill", "test"] as const;
export type ColumnKind = (typeof COLUMN_KINDS)[number];

/** What the work itself says of one student in one column. */
export type WorkSays =
  /** It's here, and waits for the teacher. */
  | { is: "in" }
  | { is: "notIn"; isLate: boolean }
  /** `workId` is the try it was read from. Null for what several pieces of work come to. */
  | { is: "scored"; outOf: number; points: number; workId: string | null };

export const CELL_STATES = [
  "excused",
  "given",
  "missing",
  /** It was before they came, or after they left. */
  "notOwed",
  "notYet",
  "toCheck",
] as const;

export type Cell = {
  /** What a mark that filled itself came from, such as 8 of 10. */
  from: { outOf: number; points: number } | null;
  /** It's on their Today to hand in, so nobody needs to ask for it again. */
  isAsked: boolean;
  /** Written by a person, over whatever the work says. */
  isTyped: boolean;
  state: (typeof CELL_STATES)[number];
  value: MarkValue;
};

type SavedMark = { isExcused: boolean; level: string | null; number: number | null };

const NOTHING = { from: null, isAsked: false, isTyped: false, value: null };

export const NOT_OWED: Cell = { ...NOTHING, state: "notOwed" };

function toStateOfWork(says: WorkSays | null, hasOthers: boolean): Cell["state"] {
  if (says?.is === "in") {
    return "toCheck";
  }

  if (says?.is === "notIn") {
    return says.isLate ? "missing" : "notYet";
  }

  // By hand, a blank is a missing mark once somebody in the class has theirs.
  return hasOthers ? "missing" : "notYet";
}

export function toCell({
  hasOthers,
  isAsked = false,
  isOwed,
  mark,
  says,
  scale,
}: {
  hasOthers: boolean;
  /** A teacher asked them for it. */
  isAsked?: boolean;
  /** They were in the class when it was asked. */
  isOwed: boolean;
  mark: SavedMark | null;
  says: WorkSays | null;
  scale: Scale | null;
}): Cell {
  if (!isMarked(scale)) {
    return NOT_OWED;
  }

  const typed = mark?.level ?? mark?.number ?? null;

  if (mark?.isExcused || typed !== null) {
    return mark?.isExcused
      ? { ...NOTHING, isTyped: true, state: "excused" }
      : { ...NOTHING, isTyped: true, state: "given", value: typed };
  }

  if (says?.is === "scored" && says.outOf > 0) {
    const { outOf, points } = says;
    const value = markFromPoints({ outOf, points: Math.min(points, outOf), scale });
    return { ...NOTHING, from: { outOf, points }, state: "given", value };
  }

  return {
    ...NOTHING,
    isAsked: isAsked && isOwed,
    state: isOwed ? toStateOfWork(says, hasOthers) : "notOwed",
  };
}

/** What a skill or a habit weighs: it's owed like any other mark, and nothing is made of it. */
export const COUNTS_FOR_NOTHING = 0;

type Weighed = { cell: Pick<Cell, "state" | "value">; weight: number };

/**
 * A term's result as its cells stand. The screen adds it up with this very function as a teacher types. What
 * counts for nothing may be on levels of its own, so it's never read here: it's there, or still owed.
 */
export function addUpCells({
  cells,
  scale,
}: {
  cells: readonly Weighed[];
  scale: Scale | null;
}): TermResult {
  const owed = cells.filter(({ cell }) => cell.state !== "notOwed" && cell.state !== "notYet");

  const { missing, value } = addUpMarks({
    marks: owed
      .filter(({ weight }) => weight !== COUNTS_FOR_NOTHING)
      .map(({ cell, weight }) => ({
        excused: cell.state === "excused",
        value: cell.value,
        weight,
      })),
    scale,
  });

  const others = owed.filter(
    ({ cell, weight }) =>
      weight === COUNTS_FOR_NOTHING && cell.state !== "excused" && cell.value === null,
  );

  return { missing: missing + others.length, value };
}
