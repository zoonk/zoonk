import { rectanglePath, trim } from "../drawing.ts";
import { INNER_CELLS, MARK_CELLS, isBlack } from "./mark-shape.ts";

/** One path for the whole mark. Runs of cells are one rectangle, so no hairline shows between them. */
export function markPath({
  pattern,
  size,
  x,
  y,
}: {
  pattern: number;
  size: number;
  x: number;
  y: number;
}) {
  const cell = size / MARK_CELLS;

  const outside = rectanglePath({ height: size, width: size, x, y });
  const inside = `M${trim(x + cell)} ${trim(y + cell)}v${trim(INNER_CELLS * cell)}h${trim(INNER_CELLS * cell)}v${trim(-INNER_CELLS * cell)}z`;

  const cells = Array.from({ length: INNER_CELLS * INNER_CELLS }, (_, at) => ({
    column: at % INNER_CELLS,
    row: Math.floor(at / INNER_CELLS),
  }))
    .filter(({ column, row }) => isBlack(pattern, column, row))
    .map(({ column, row }) =>
      rectanglePath({
        height: cell,
        width: cell,
        x: x + (column + 1) * cell,
        y: y + (row + 1) * cell,
      }),
    );

  return [outside, inside, ...cells].join("");
}
