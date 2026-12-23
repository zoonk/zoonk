import { type GrayImage } from "../gray-image.ts";
import { type Box, CODE_COLUMNS, CODE_ROWS } from "../layout-sheet.ts";
import { sampleAt } from "./image.ts";
import { type PageMap } from "./page-map.ts";
import { type SheetCode, decodeSheetCode } from "./sheet-code.ts";

type Shift = { x: number; y: number };
type Look = { box: Box; image: GrayImage; toPicture: PageMap };

/** Under half a cell, so a part never lands on its neighbor. */
const PART_REACH = 0.75;
const PART_STEP = 0.25;
const STEP = 0.5;
const FARTHEST = 2;

/** A curled page moves the code. One cell off looks just as crisp, and only its checks can tell. */
const TRIES = shiftsWithin(FARTHEST, STEP).toSorted(
  (one, other) => Math.hypot(one.x, one.y) - Math.hypot(other.x, other.y),
);

const CELLS = Array.from({ length: CODE_COLUMNS * CODE_ROWS }, (_, at) => at);

/** A fold can run through the code, so each quarter of it is lined up again on its own. */
const PARTS = [0, 1, 2, 3].map((part) => CELLS.filter((at) => partOf(at) === part));

export function readCode(look: Look): SheetCode | null {
  for (const shift of TRIES) {
    const parts = PARTS.map((cells) => bestNear({ cells, look, shift }));

    const code = decodeSheetCode(
      isInk(CELLS.map((at) => cellAt({ at, look, shift: parts[partOf(at)]!, spots: FULL_LOOK }))),
    );

    if (code) {
      return code;
    }
  }

  return null;
}

function partOf(at: number) {
  const isRight = at % CODE_COLUMNS >= CODE_COLUMNS / 2;
  const isLow = Math.floor(at / CODE_COLUMNS) >= CODE_ROWS / 2;

  return Number(isRight) + 2 * Number(isLow);
}

function shiftsWithin(reach: number, step: number): Shift[] {
  const steps = Math.round(reach / step);
  const width = 2 * steps + 1;

  return Array.from({ length: width * width }, (_, at) => ({
    x: ((at % width) - steps) * step,
    y: (Math.floor(at / width) - steps) * step,
  }));
}

function bestNear({ cells, look, shift }: { cells: number[]; look: Look; shift: Shift }): Shift {
  return shiftsWithin(PART_REACH, PART_STEP)
    .map((near) => {
      const moved = { x: shift.x + near.x, y: shift.y + near.y };

      return { moved, spread: spreadOf(cells, look, moved) };
    })
    .reduce((best, other) => (other.spread > best.spread ? other : best)).moved;
}

const QUICK_LOOK = [0.2, 0.8];
const FULL_LOOK = [0.3, 0.5, 0.7];

/** Highest when every look lands inside a cell, and none on the line between two. */
function spreadOf(cells: number[], look: Look, shift: Shift) {
  const values = cells.map((at) => cellAt({ at, look, shift, spots: QUICK_LOOK }));
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;

  return values.reduce((sum, value) => sum + (value - mean) ** 2, 0);
}

function cellAt({
  at,
  look: { box, image, toPicture },
  shift,
  spots,
}: {
  at: number;
  look: Look;
  shift: Shift;
  spots: number[];
}) {
  let sum = 0;

  for (const across of spots) {
    for (const down of spots) {
      const point = toPicture(
        box.x + shift.x + ((at % CODE_COLUMNS) + across) * (box.width / CODE_COLUMNS),
        box.y + shift.y + (Math.floor(at / CODE_COLUMNS) + down) * (box.height / CODE_ROWS),
      );

      sum += sampleAt(image, point.x, point.y);
    }
  }

  return sum / spots.length ** 2;
}

/** Cells around a cell that say what's light and dark there. */
const REACH = 3;

function isInk(cells: number[]) {
  return cells.map((value, at) => {
    const near = cells.filter(
      (_, other) =>
        Math.abs((other % CODE_COLUMNS) - (at % CODE_COLUMNS)) <= REACH &&
        Math.abs(Math.floor(other / CODE_COLUMNS) - Math.floor(at / CODE_COLUMNS)) <= REACH,
    );

    return value < (Math.min(...near) + Math.max(...near)) / 2;
  });
}
