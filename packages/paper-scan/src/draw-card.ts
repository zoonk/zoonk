import { markPath } from "./_utils/mark-path.ts";
import { CARD_PATTERNS } from "./_utils/mark-shape.ts";
import { type Drawing, trim } from "./drawing.ts";

export type Answer = "A" | "B" | "C" | "D";

/** The letter on each edge, clockwise from the top. The one that's up is the answer. */
export const CARD_ANSWERS: readonly Answer[] = ["A", "B", "C", "D"];

/** Cards are numbered from 1 to this. */
export const CARD_COUNT = CARD_PATTERNS.length;

const MARK_SHARE = 0.82;
const CUT_SHARE = 0.1;
const LETTER_SHARE = 0.026;

/**
 * A square card with its number, held with one side up to answer A, B, C or D. Each letter stands
 * upright when its side is up and is too small to read from the next desk. The corner to the left
 * of the A is cut, so a hand can tell the sides apart too.
 */
export function drawCard({ number, side }: { number: number; side: number }): Drawing & {
  /** Where to cut the card out. */
  cut: string;
} {
  const pattern = CARD_PATTERNS[number - 1];

  if (pattern === undefined) {
    throw new RangeError(`Cards go from 1 to ${CARD_COUNT}, not ${number}.`);
  }

  const mark = side * MARK_SHARE;
  const margin = (side - mark) / 2;
  const cut = trim(side * CUT_SHARE);
  const near = margin * 0.42;
  const size = side * LETTER_SHARE;

  const places = [
    { x: side / 2, y: near },
    { x: side - near, y: side / 2 },
    { x: side / 2, y: side - near },
    { x: near, y: side / 2 },
  ];

  return {
    cut: `M${cut} 0H${trim(side)}V${trim(side)}H0V${cut}z`,
    height: side,
    shapes: [
      { ink: "black", kind: "fill", path: markPath({ pattern, size: mark, x: margin, y: margin }) },
      ...places.map(({ x, y }, i) => ({
        ink: "gray" as const,
        kind: "text" as const,
        size,
        text: CARD_ANSWERS[i]!,
        turn: i * 90,
        x,
        y,
      })),
      {
        ink: "gray",
        kind: "text",
        size,
        text: String(number),
        turn: 0,
        x: side - near,
        y: side - near,
      },
    ],
    width: side,
  };
}
