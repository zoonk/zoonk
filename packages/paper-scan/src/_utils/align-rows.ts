import { type GrayImage } from "../gray-image.ts";
import { BUBBLE_RADIUS, BUBBLE_STEP, type Bubble, ROW } from "../layout-sheet.ts";
import { sampleAt } from "./image.ts";
import { type PageMap, type Spot, placeIn, spotAt } from "./page-map.ts";

export type AlignedRow = {
  /** Circles stand where none was printed, so the row could be its neighbor. */
  isLost: boolean;
  spots: Spot[];
};

type Row = { bubbles: readonly Bubble[] };
type Shift = { clarity: number; x: number; y: number };

const FARTHEST = 3;
const MAX_CHANGE = 2;
const FIRST_STEP = 0.5;
const FINE_STEP = 0.12;
const FINE_STEPS = 5;
/** The ends of a row move apart a little where the page bends. */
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

  const shifts = followRows({ image, rows, spots });
  const lostColumns = findLostColumns({ image, rows, shifts, toPicture });

  return rows.map((row, i) => ({
    isLost: lostColumns.has(columnOf(row)),
    spots: spots[i]!.map((spot) => {
      const near = { around: shifts[i]!, image, row: [spot], step: OWN_STEP, steps: OWN_STEPS };
      const own = bestShift({ ...near, around: bestShift(near), step: FINE_STEP, steps: 2 });

      return { ...spot, middle: placeIn(spot, own.x, own.y) };
    }),
  }));
}

/**
 * Paper bends little from one row to the next, so the search starts at the row nearest the page's
 * top corner, where the marks hold it in place, and each row starts from its nearest found one.
 */
function followRows({
  image,
  rows,
  spots,
}: {
  image: GrayImage;
  rows: readonly Row[];
  spots: readonly Spot[][];
}): Shift[] {
  const shifts = new Map<number, Shift>();
  const top = { bubbles: [{ x: 0, y: 0 }] };

  while (shifts.size < rows.length) {
    const next = closestPair({ found: [...shifts.keys()], rows, top });
    const start = shifts.get(next.from) ?? { x: 0, y: 0 };
    const row = spots[next.to]!;
    const steps = Math.round((shifts.size === 0 ? FARTHEST : MAX_CHANGE) / FIRST_STEP);
    const rough = bestShift({ around: start, image, row, step: FIRST_STEP, steps });

    shifts.set(
      next.to,
      bestShift({ around: rough, image, row, step: FINE_STEP, steps: FINE_STEPS }),
    );
  }

  return rows.map((_, i) => shifts.get(i)!);
}

function closestPair({ found, rows, top }: { found: number[]; rows: readonly Row[]; top: Row }) {
  let best = { from: -1, to: 0 };
  let closest = Infinity;

  for (const [to, row] of rows.entries()) {
    if (!found.includes(to)) {
      for (const from of found.length > 0 ? found : [-1]) {
        const apart = distance(rows[from] ?? top, row);

        if (apart < closest) {
          closest = apart;
          best = { from, to };
        }
      }
    }
  }

  return best;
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

function distance(one: Row, other: Row) {
  return Math.hypot(
    one.bubbles[0]!.x - other.bubbles[0]!.x,
    one.bubbles[0]!.y - other.bubbles[0]!.y,
  );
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
