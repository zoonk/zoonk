import { type GrayImage } from "../gray-image.ts";
import { BUBBLE_RADIUS, BUBBLE_STEP, type Bubble, ROW } from "../layout-sheet.ts";
import { sampleAt } from "./image.ts";
import { type PageMap, type Spot, placeIn, spotAt } from "./page-map.ts";

export type AlignedRow = {
  /** Rows that stand under each other, and are lined up right or wrong together. */
  column: number;
  /** Circles stand where none was printed, so the row could be its neighbor. */
  isLost: boolean;
  spots: Spot[];
};

type Row = { bubbles: readonly Bubble[] };
type Shift = { clarity: number; x: number; y: number };

const FARTHEST = 3;
const STARTS = [0, -2 * FARTHEST, 2 * FARTHEST];
const MAX_CHANGE = 2;
const FIRST_STEP = 0.5;
const FINE_STEP = 0.12;
const FINE_STEPS = 5;
const OWN_STEP = 0.35;
const OWN_STEPS = 4;
const ANGLES = 12;

const CIRCLE = Array.from({ length: ANGLES }, (_, i) => ({
  x: Math.cos((2 * Math.PI * i) / ANGLES),
  y: Math.sin((2 * Math.PI * i) / ANGLES),
}));

/** Folds move bubbles too, so each row is found by its own printed circles. */
export function alignRows({
  image,
  rows,
  toPicture,
}: {
  image: GrayImage;
  rows: readonly Row[];
  toPicture: PageMap;
}): AlignedRow[] {
  const spots = rows.map((row) => row.bubbles.map(({ x, y }) => spotAt({ toPicture, x, y })));
  const shifts: Shift[] = [];

  for (const column of new Set(rows.map((row) => columnOf(row)))) {
    const places = rows.flatMap((row, i) => (columnOf(row) === column ? [i] : []));
    const found = alignColumn({ image, rows: places.map((i) => spots[i]!) });

    for (const [at, i] of places.entries()) {
      shifts[i] = found[at]!;
    }
  }

  const lostColumns = findLostColumns({ image, rows, shifts, toPicture });

  return rows.map((row, i) => ({
    column: columnOf(row),
    isLost: lostColumns.has(columnOf(row)),
    spots: alignBubbles({ around: shifts[i]!, image, row: spots[i]! }),
  }));
}

/**
 * Paper bends little from one row to the next, so each row's search starts where the row above was
 * found. A fold can move a whole column by a row, so the first row tries three places, and the
 * column goes where the most printed circles line up.
 */
function alignColumn({ image, rows }: { image: GrayImage; rows: readonly Spot[][] }): Shift[] {
  return STARTS.map((startDown) => {
    const shifts: Shift[] = [];

    for (const row of rows) {
      const around = shifts.at(-1) ?? { x: 0, y: startDown };
      const steps = Math.round((shifts.length === 0 ? FARTHEST : MAX_CHANGE) / FIRST_STEP);
      const rough = bestShift({ around, image, row, step: FIRST_STEP, steps });

      shifts.push(bestShift({ around: rough, image, row, step: FINE_STEP, steps: FINE_STEPS }));
    }

    return shifts;
  }).reduce((best, other) => (totalClarity(other) > totalClarity(best) ? other : best));
}

/**
 * A fold can bend one row in the middle. The bubble that shows best holds the row's place, and each
 * one beside it starts from the one before.
 */
function alignBubbles({
  around,
  image,
  row,
}: {
  around: Shift;
  image: GrayImage;
  row: readonly Spot[];
}): Spot[] {
  const alignOne = (spot: Spot, start: Shift) => {
    const near = { image, row: [spot] };
    const rough = bestShift({ ...near, around: start, step: OWN_STEP, steps: OWN_STEPS });

    return bestShift({ ...near, around: rough, step: FINE_STEP, steps: 2 });
  };

  const own = row.map((spot) => alignOne(spot, around));

  const clearest = own.reduce(
    (best, { clarity }, i) => (clarity > own[best]!.clarity ? i : best),
    0,
  );

  for (let i = clearest + 1; i < row.length; i++) {
    own[i] = clearer(own[i]!, alignOne(row[i]!, own[i - 1]!));
  }

  for (let i = clearest - 1; i >= 0; i--) {
    own[i] = clearer(own[i]!, alignOne(row[i]!, own[i + 1]!));
  }

  return row.map((spot, i) => ({ ...spot, middle: placeIn(spot, own[i]!.x, own[i]!.y) }));
}

function clearer(one: Shift, other: Shift) {
  return other.clarity > one.clarity ? other : one;
}

function columnOf(row: Row) {
  return Math.round(row.bubbles[0]!.x);
}

/**
 * A column read one row or one choice off still looks right, except at its ends: a printed circle
 * is left over where the page has none.
 */
function findLostColumns({
  image,
  rows,
  shifts,
  toPicture,
}: {
  image: GrayImage;
  rows: readonly Row[];
  shifts: readonly Shift[];
  toPicture: PageMap;
}) {
  const printed = rows.flatMap((row) => row.bubbles);

  const isPrinted = (x: number, y: number) =>
    printed.some((bubble) => Math.hypot(bubble.x - x, bubble.y - y) < 2 * BUBBLE_RADIUS);

  return new Set(
    rows
      .filter((row, i) => {
        const left = row.bubbles[0]!;
        const right = row.bubbles.at(-1)!;

        const beyond = [
          { x: left.x - BUBBLE_STEP, y: left.y },
          { x: right.x + BUBBLE_STEP, y: right.y },
          ...row.bubbles.flatMap(({ x, y }) => [
            { x, y: y - ROW },
            { x, y: y + ROW },
          ]),
        ].filter(({ x, y }) => !isPrinted(x, y));

        return beyond.some(({ x, y }) =>
          isCircle({ image, shift: shifts[i]!, spot: spotAt({ toPicture, x, y }) }),
        );
      })
      .map((row) => columnOf(row)),
  );
}

const CIRCLE_REACH = 0.8;
const MIN_CIRCLE_SIDES = 11;
const MIN_CIRCLE_STEP = 12;

function isCircle({ image, shift, spot }: { image: GrayImage; shift: Shift; spot: Spot }) {
  for (let i = -2; i <= 2; i++) {
    for (let j = -2; j <= 2; j++) {
      const x = shift.x + (j / 2) * CIRCLE_REACH;
      const y = shift.y + (i / 2) * CIRCLE_REACH;
      const sides = CIRCLE.filter((side) => stepAt({ image, side, spot, x, y }) > MIN_CIRCLE_STEP);

      if (sides.length >= MIN_CIRCLE_SIDES) {
        return true;
      }
    }
  }

  return false;
}

function totalClarity(shifts: Shift[]) {
  return shifts.reduce((sum, shift) => sum + shift.clarity, 0);
}

function bestShift({
  around,
  image,
  row,
  step,
  steps,
}: {
  around: { x: number; y: number };
  image: GrayImage;
  row: readonly Spot[];
  step: number;
  steps: number;
}): Shift {
  let best: Shift = { clarity: -Infinity, x: around.x, y: around.y };

  for (let i = -steps; i <= steps; i++) {
    for (let j = -steps; j <= steps; j++) {
      const x = around.x + j * step;
      const y = around.y + i * step;
      let clarity = 0;

      for (const spot of row) {
        for (const side of CIRCLE) {
          clarity += stepAt({ image, side, spot, x, y });
        }
      }

      if (clarity > best.clarity) {
        best = { clarity, x, y };
      }
    }
  }

  return best;
}

const OUTSIDE = BUBBLE_RADIUS + 0.7;

/** How much brighter the paper just outside the circle is than its line, on one side. */
function stepAt({
  image,
  side,
  spot,
  x,
  y,
}: {
  image: GrayImage;
  side: { x: number; y: number };
  spot: Spot;
  x: number;
  y: number;
}) {
  const on = placeIn(spot, x + side.x * BUBBLE_RADIUS, y + side.y * BUBBLE_RADIUS);
  const off = placeIn(spot, x + side.x * OUTSIDE, y + side.y * OUTSIDE);

  return sampleAt(image, off.x, off.y) - sampleAt(image, on.x, on.y);
}
