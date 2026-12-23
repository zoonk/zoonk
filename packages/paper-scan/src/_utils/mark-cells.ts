import { MARK_CELLS } from "./mark-shape.ts";

/** The mark's cells and one cell of paper around them. */
export const SPAN = MARK_CELLS + 2;

export const PLACES = Array.from({ length: SPAN * SPAN }, (_, at) => at);
export const PAPER = PLACES.filter((at) => isPaper(at));
export const FRAME = PLACES.filter((at) => isFrame(at));

export const SIDES = [0, 1, 2, 3].map((side) => ({
  frame: alongSide(side, 1),
  paper: alongSide(side, 0),
}));

export const INSIDE = PLACES.filter((at) => !isPaper(at) && !isFrame(at));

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

export function isPaper(at: number) {
  return depth(at) === 0;
}

export function isFrame(at: number) {
  return depth(at) === 1;
}

/** Pulls a slope toward flat when few cells back it. */
const SLOPE_DOUBT = 15;

export type Plane = { base: number; perColumn: number; perRow: number };

/** Light falls unevenly over a card, so ink and paper each get a slope of their own. */
export function fitPlane(places: number[], valueAt: (at: number) => number): Plane {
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

export function planeAt(plane: Plane, at: number) {
  return planeOver(plane, at % SPAN, Math.floor(at / SPAN));
}

/** `column` and `row` count from the middle of the first cell of paper. */
export function planeOver({ base, perColumn, perRow }: Plane, column: number, row: number) {
  const middle = (SPAN - 1) / 2;

  return base + perColumn * (column - middle) + perRow * (row - middle);
}
