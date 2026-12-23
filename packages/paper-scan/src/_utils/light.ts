import { type GrayImage } from "../gray-image.ts";
import { type Homography, mapPoint } from "./homography.ts";
import { sampleAt } from "./image.ts";
import { FRAME, INSIDE, PAPER, SIDES, SPAN, fitPlane, planeAt } from "./mark-cells.ts";
import { INNER_CELLS, MARK_CELLS } from "./mark-shape.ts";

const MIN_CONTRAST = 20;
/** Of the 6 cells along a side: a thumb can cover one of the frame, and two thumbs the paper. */
const MIN_FRAME = 5;
const MIN_PAPER = 4;
const MIN_BRIGHT_CELLS = 5;

export type Light = {
  /** The 16 inner cells from -1, ink, to 1, paper. */
  cells: Float64Array;
  /** The same for any brightness, `column` and `row` cells from the middle of the first paper. */
  levelAt: LevelAt;
};

type LevelAt = (place: { brightness: number; column: number; row: number }) => number;

/** How bright each cell of the mark and of the paper around it is. */
export function readCells({ image, matrix }: { image: GrayImage; matrix: Homography }) {
  const seen = new Float64Array(SPAN * SPAN);

  for (let row = 0; row < SPAN; row++) {
    for (let column = 0; column < SPAN; column++) {
      seen[row * SPAN + column] = cellBrightness({ column, image, matrix, row });
    }
  }

  return seen;
}

/** Light that's even or fades across the mark. Null when there's no frame around it. */
export function evenLight(seen: Float64Array): Light | null {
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

  const above = seen.map(
    (value, at) => value - planeAt(inkPlane, at % SPAN, Math.floor(at / SPAN)),
  );

  const white = brightInside(above);

  const bright = [...INSIDE, ...PAPER].filter(
    (at) => above[at]! > white * 0.65 && above[at]! < white * 1.35,
  );

  if (bright.length < MIN_BRIGHT_CELLS) {
    return null;
  }

  const paperPlane = fitPlane(bright, (at) => above[at]!);

  return makeLight(seen, ({ brightness, column, row }) => {
    const paper = Math.max(planeAt(paperPlane, column, row), 10);

    return (2 * (brightness - planeAt(inkPlane, column, row))) / paper - 1;
  });
}

const MIN_STEP_SHARE = 0.5;
const MAX_FRAME_FAULTS = 1;
const MAX_PAPER_FAULTS = 2;

/**
 * A sunbeam or a projector can end in the middle of a card, so one limit can't tell ink from paper.
 * Paper on both ends of a row, or of a column, then says how much light falls between them.
 */
export function lightAcross(seen: Float64Array, direction: "columns" | "rows"): Light | null {
  const sides = SIDES.map(({ frame, paper }) =>
    frame.map((at, i) => {
      const bright = seen[paper[i]!]!;
      const next = Math.max(seen[paper[i - 1]!] ?? 0, seen[paper[i + 1]!] ?? 0);

      return { ink: seen[at]!, isPaperFine: bright > next * 0.75, paper: bright };
    }),
  );

  const all = sides.flat();
  const inkShare = median(all.map(({ ink, paper }) => ink / Math.max(paper, 1)));

  const isStep = (cell: { ink: number; paper: number }) =>
    1 - cell.ink / Math.max(cell.paper, 1) > (1 - inkShare) * MIN_STEP_SHARE;

  const isWhole = sides.every((side) => {
    const faults = side.filter((cell) => !isStep(cell));
    const ofFrame = faults.filter((cell) => cell.isPaperFine).length;

    return ofFrame <= MAX_FRAME_FAULTS && faults.length - ofFrame <= MAX_PAPER_FAULTS;
  });

  if (!isWhole || median(all.map(({ ink, paper }) => paper - ink)) < MIN_CONTRAST) {
    return null;
  }

  const [top, right, bottom, left] = sides.map((side) => side.map((cell) => cell.paper));
  const [first, last] = direction === "rows" ? [left!, right!] : [top!, bottom!];

  return makeLight(seen, ({ brightness, column, row }) => {
    const [across, along] = direction === "rows" ? [column, row] : [row, column];
    const place = Math.min(Math.max(Math.round(along) - 1, 0), MARK_CELLS - 1);
    const share = across / (SPAN - 1);
    const paper = Math.max(first[place]! * (1 - share) + last[place]! * share, 1);

    return (2 * (brightness / paper - inkShare)) / (1 - inkShare) - 1;
  });
}

function makeLight(seen: Float64Array, levelAt: LevelAt): Light {
  return {
    cells: sharpen(
      seen.map((brightness, at) =>
        levelAt({ brightness, column: at % SPAN, row: Math.floor(at / SPAN) }),
      ),
    ),
    levelAt,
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
  const cells = new Float64Array(INSIDE.length);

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
