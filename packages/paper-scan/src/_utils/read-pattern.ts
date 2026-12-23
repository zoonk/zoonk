import { type GrayImage } from "../gray-image.ts";
import { type Mark } from "./find-marks.ts";
import { type Homography, fitHomography } from "./homography.ts";
import { type Point } from "./image.ts";
import { type Light, evenLight, lightAcross, readCells } from "./light.ts";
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

  if (!matrix) {
    return null;
  }

  const cells = readCells({ image, matrix });

  const found =
    readUnder({ book, image, light: evenLight(cells), matrix }) ??
    readUnder({ book, image, light: lightAcross(cells, "rows"), matrix }) ??
    readUnder({ book, image, light: lightAcross(cells, "columns"), matrix });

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

function readUnder({
  book,
  image,
  light,
  matrix,
}: {
  book: PatternBook;
  image: GrayImage;
  light: Light | null;
  matrix: Homography;
}) {
  const found = light && match(book, light.cells);

  return found && mismatch({ image, light, matrix, pattern: book[found.entry]! }) <= MAX_MISMATCH
    ? found
    : null;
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
