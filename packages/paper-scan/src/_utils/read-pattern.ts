import { type GrayImage } from "../gray-image.ts";
import { type Mark } from "./find-marks.ts";
import { type Homography, fitHomography, mapPoint } from "./homography.ts";
import { type Point, sampleAt } from "./image.ts";
import { FRAME, INSIDE, PAPER, type Plane, SIDES, SPAN, fitPlane, planeAt } from "./mark-cells.ts";
import { INNER_CELLS, MARK_CELLS, isBlack } from "./mark-shape.ts";
import { mismatch } from "./mismatch.ts";

const TURNS = 4;
const INNER = INNER_CELLS * INNER_CELLS;

const UNIT_SQUARE: Point[] = [
  { x: 0, y: 0 },
  { x: MARK_CELLS, y: 0 },
  { x: MARK_CELLS, y: MARK_CELLS },
  { x: 0, y: MARK_CELLS },
];

/** Each pattern turned four ways, as +1 for paper and -1 for ink. */
export type PatternBook = Float32Array[];

export function makePatternBook(patterns: readonly number[]): PatternBook {
  return patterns.flatMap((pattern) =>
    Array.from({ length: TURNS }, (_, turn) => {
      const cells = new Float32Array(INNER);

      for (let row = 0; row < INNER_CELLS; row++) {
        for (let column = 0; column < INNER_CELLS; column++) {
          cells[row * INNER_CELLS + column] = isBlack(pattern, ...turnCell({ column, row, turn }))
            ? -1
            : 1;
        }
      }

      return cells;
    }),
  );
}

/** Where the cell seen at this place was printed, when the mark is turned clockwise. */
function turnCell({
  column,
  row,
  turn,
}: {
  column: number;
  row: number;
  turn: number;
}): [number, number] {
  const last = INNER_CELLS - 1;

  switch (turn) {
    case 1:
      return [row, last - column];
    case 2:
      return [last - column, last - row];
    case 3:
      return [last - row, column];
    default:
      return [column, row];
  }
}

/** In rendered rooms 98 of 100 right readings stay under this, and every wrong one is over 0.16. */
const MAX_MISMATCH = 0.13;

export function readPattern({
  book,
  corners,
  image,
}: {
  book: PatternBook;
  corners: Point[];
  image: GrayImage;
}): Mark | null {
  const matrix = fitHomography({ from: UNIT_SQUARE, to: corners });
  const light = matrix && readLight({ image, matrix });

  if (!light) {
    return null;
  }

  const found = match(book, light.cells);

  if (!found || mismatch({ image, light, matrix, pattern: book[found.entry]! }) > MAX_MISMATCH) {
    return null;
  }

  const turn = found.entry % TURNS;

  return {
    corners: corners.map((_, i) => corners[(i + turn) % TURNS]!),
    index: Math.floor(found.entry / TURNS),
    sureness: found.sureness,
  };
}

const MIN_CONTRAST = 20;
/** Of the 6 cells along a side: a thumb can cover one of the frame, and two thumbs the paper. */
const MIN_FRAME = 5;
const MIN_PAPER = 4;
const MIN_BRIGHT_CELLS = 5;

export type Light = {
  /** The 16 inner cells from -1, ink, to 1, paper. */
  cells: Float64Array;
  /** Ink's brightness across the mark, and how much brighter paper is there. */
  ink: Plane;
  paper: Plane;
};

/** What ink and paper look like across the mark, or null when there's no frame around it. */
function readLight({ image, matrix }: { image: GrayImage; matrix: Homography }): Light | null {
  const seen = new Float64Array(SPAN * SPAN);

  for (let row = 0; row < SPAN; row++) {
    for (let column = 0; column < SPAN; column++) {
      seen[row * SPAN + column] = cellBrightness({ column, image, matrix, row });
    }
  }

  const ink = median(FRAME.map((at) => seen[at]!));
  const light = brightInside(seen);

  if (light - ink < MIN_CONTRAST) {
    return null;
  }

  const limit = ink + (light - ink) / 2;

  // Glare can wipe out a whole row, and the frame then seems to start one cell late. The row it
  // would start from shows as ink where that side's paper should be.
  const isWhole = SIDES.every(
    ({ frame, paper }) =>
      count(frame, (at) => seen[at]! < limit) >= MIN_FRAME &&
      count(paper, (at) => seen[at]! > limit) >= MIN_PAPER,
  );

  if (!isWhole) {
    return null;
  }

  const inkPlane = fitPlane(
    FRAME.filter((at) => seen[at]! < limit),
    (at) => seen[at]!,
  );

  const above = seen.map((value, at) => value - planeAt(inkPlane, at));
  const white = brightInside(above);

  const bright = [...INSIDE, ...PAPER].filter(
    (at) => above[at]! > white * 0.65 && above[at]! < white * 1.35,
  );

  if (bright.length < MIN_BRIGHT_CELLS) {
    return null;
  }

  const paperPlane = fitPlane(bright, (at) => above[at]!);

  return {
    cells: sharpen(
      above.map((value, at) => (2 * value) / Math.max(planeAt(paperPlane, at), 10) - 1),
    ),
    ink: inkPlane,
    paper: paperPlane,
  };
}

/** Every pattern has at least 6 paper cells, so the middle of the 6 brightest is paper. */
function brightInside(levels: Float64Array) {
  const inside = INSIDE.map((at) => levels[at]!).toSorted((a, b) => b - a);

  return (inside[2]! + inside[3]!) / 2;
}

function count(places: number[], test: (at: number) => boolean) {
  return places.filter((at) => test(at)).length;
}

function cellBrightness({
  column,
  image,
  matrix,
  row,
}: {
  column: number;
  image: GrayImage;
  matrix: Homography;
  row: number;
}) {
  const x = paperCenter(column);
  const y = paperCenter(row);
  let sum = 0;

  for (let i = -1; i <= 1; i++) {
    for (let j = -1; j <= 1; j++) {
      const point = mapPoint(matrix, x + j * SPREAD, y + i * SPREAD);
      sum += sampleAt(image, point.x, point.y);
    }
  }

  return sum / 9;
}

const SPREAD = 0.2;
/** The paper around a mark can be thinner than a cell, so it's read close to the frame. */
const PAPER_AWAY = 0.35;

function paperCenter(index: number) {
  if (index === 0) {
    return -PAPER_AWAY;
  }

  return index === SPAN - 1 ? MARK_CELLS + PAPER_AWAY : index - 0.5;
}

function median(values: number[]) {
  return [...values].toSorted((a, b) => a - b)[values.length >> 1]!;
}

const SHARPEN = 0.25;

/** Blur mixes a small cell with the four beside it. This takes part of that back out. */
function sharpen(levels: Float64Array) {
  const cells = new Float64Array(INNER);

  for (let row = 0; row < INNER_CELLS; row++) {
    for (let column = 0; column < INNER_CELLS; column++) {
      const at = (row + 2) * SPAN + column + 2;
      const value = levels[at]!;
      const around = levels[at - 1]! + levels[at + 1]! + levels[at - SPAN]! + levels[at + SPAN]!;

      cells[row * INNER_CELLS + column] = Math.min(
        Math.max(value + SHARPEN * (value - around / 4), -1),
        1,
      );
    }
  }

  return cells;
}

/** Any two patterns differ in 6 cells, so a perfect reading leads the next best by 12. */
const FULL_LEAD = 12;

/** One wrong cell leaves a lead of 8 at most. No wrong reading of a hidden card came near this. */
const MIN_LEAD = 10.5;

function match(book: PatternBook, cells: Float64Array) {
  let best = -Infinity;
  let second = -Infinity;
  let entry = 0;

  for (const [i, pattern] of book.entries()) {
    let score = 0;

    for (let cell = 0; cell < INNER; cell++) {
      score += pattern[cell]! * cells[cell]!;
    }

    if (score > best) {
      second = best;
      best = score;
      entry = i;
    } else if (score > second) {
      second = score;
    }
  }

  if (best - second < MIN_LEAD) {
    return null;
  }

  return { entry, sureness: Math.min((best - second) / FULL_LEAD, 1) };
}
