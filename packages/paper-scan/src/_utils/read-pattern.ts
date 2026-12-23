import { type GrayImage } from "../gray-image.ts";
import { type Mark } from "./find-marks.ts";
import { type Homography, fitHomography, mapPoint } from "./homography.ts";
import { type Point, sampleAt } from "./image.ts";
import { INNER_CELLS, MARK_CELLS, isBlack } from "./mark-shape.ts";

const TURNS = 4;
const INNER = INNER_CELLS * INNER_CELLS;
/** The mark's cells and one cell of paper around them. */
const SPAN = MARK_CELLS + 2;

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
  const cells = matrix && readCells({ image, matrix });

  if (!cells) {
    return null;
  }

  const found = match(book, cells);

  if (!found) {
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
/** Of the 6 cells along a side. Two thumbs can cover the others. */
const MIN_PER_SIDE = 4;
const MIN_BRIGHT_CELLS = 5;

const PLACES = Array.from({ length: SPAN * SPAN }, (_, at) => at);
const PAPER = PLACES.filter((at) => isPaper(at));
const FRAME = PLACES.filter((at) => isFrame(at));

const SIDES = [0, 1, 2, 3].map((side) => ({
  frame: alongSide(side, 1),
  paper: alongSide(side, 0),
}));

const INSIDE = PLACES.filter((at) => !isPaper(at) && !isFrame(at));

/** The 16 inner cells from -1 (ink) to 1 (paper), or null when there's no frame around them. */
function readCells({ image, matrix }: { image: GrayImage; matrix: Homography }) {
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
      count(frame, (at) => seen[at]! < limit) >= MIN_PER_SIDE &&
      count(paper, (at) => seen[at]! > limit) >= MIN_PER_SIDE,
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

  return sharpen(above.map((value, at) => (2 * value) / Math.max(planeAt(paperPlane, at), 10) - 1));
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

/** How many cells in from the outermost ring. */
function depth(at: number) {
  const column = at % SPAN;
  const row = Math.floor(at / SPAN);

  return Math.min(column, row, SPAN - 1 - column, SPAN - 1 - row);
}

/** The mark's 6 cells beside its top, right, bottom or left edge, that many rings in. */
function alongSide(side: number, ring: number) {
  return Array.from({ length: MARK_CELLS }, (_, i) => {
    const along = i + 1;
    const across = side === 0 || side === 3 ? ring : SPAN - 1 - ring;

    return side % 2 === 0 ? across * SPAN + along : along * SPAN + across;
  });
}

function isPaper(at: number) {
  return depth(at) === 0;
}

function isFrame(at: number) {
  return depth(at) === 1;
}

function median(values: number[]) {
  return [...values].toSorted((a, b) => a - b)[values.length >> 1]!;
}

/** Pulls a slope toward flat when few cells back it. */
const SLOPE_DOUBT = 15;

type Plane = { base: number; perColumn: number; perRow: number };

/** Light falls unevenly over a card, so ink and paper each get a slope of their own. */
function fitPlane(places: number[], valueAt: (at: number) => number): Plane {
  const middle = (SPAN - 1) / 2;
  const base = places.reduce((sum, at) => sum + valueAt(at), 0) / places.length;
  let columnTop = 0;
  let columnBottom = SLOPE_DOUBT;
  let rowTop = 0;
  let rowBottom = SLOPE_DOUBT;

  for (const at of places) {
    const x = (at % SPAN) - middle;
    const y = Math.floor(at / SPAN) - middle;
    columnTop += x * (valueAt(at) - base);
    columnBottom += x * x;
    rowTop += y * (valueAt(at) - base);
    rowBottom += y * y;
  }

  return { base, perColumn: columnTop / columnBottom, perRow: rowTop / rowBottom };
}

function planeAt({ base, perColumn, perRow }: Plane, at: number) {
  const middle = (SPAN - 1) / 2;

  return base + perColumn * ((at % SPAN) - middle) + perRow * (Math.floor(at / SPAN) - middle);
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

/** One wrong cell leaves a lead of 8 at most. In rendered rooms every wrong reading stayed under 8.4. */
const MIN_LEAD = 9.4;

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
