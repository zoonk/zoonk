import { type DrawingArea, type DrawingBook } from "@zoonk/core/library/drawings/drawing-contract";

const ROUND = 14;
/** Lines on the drawing's edge spill a little past it. */
const SPILL = 8;

function roundedPath({ height, width, x, y }: DrawingArea): string {
  const [right, bottom] = [x + width, y + height];
  const corner = (end: string) => `A${ROUND} ${ROUND} 0 0 1 ${end}`;

  return [
    `M${x + ROUND} ${y}H${right - ROUND}`,
    corner(`${right} ${y + ROUND}`),
    `V${bottom - ROUND}`,
    corner(`${right - ROUND} ${bottom}`),
    `H${x + ROUND}`,
    corner(`${x} ${bottom - ROUND}`),
    `V${y + ROUND}`,
    corner(`${x + ROUND} ${y}`),
    "Z",
  ].join("");
}

/** Fades what a screen isn't about, so the same drawing shows something else on each one. */
export function DrawingLook({ drawing, look }: { drawing: DrawingBook; look: DrawingArea }) {
  const [right, bottom] = [drawing.width + SPILL, drawing.height + SPILL];

  return (
    <path
      className="fill-(--drawing-panel) opacity-80"
      d={`M${-SPILL} ${-SPILL}H${right}V${bottom}H${-SPILL}Z${roundedPath(look)}`}
      data-slot="drawing-look"
      fillRule="evenodd"
    />
  );
}
