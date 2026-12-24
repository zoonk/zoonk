import { type SheetShapes } from "../documents/answer-sheet";
import { PAPERS, type Paper } from "../paper";

const EDGE = 12;
const MARK = 8;
const BUBBLE = 2.5;
const LETTERS = ["A", "B", "C", "D"];
const ROWS = 20;
const FIRST_ROW = 72;
const ROW_STEP = 9.5;
const COLUMN_STEP = 9;
const FIRST_BLOCK = 40;
const SECOND_BLOCK = 125;
const BLOCKS = [FIRST_BLOCK, SECOND_BLOCK];

/** Placeholder geometry with the same parts a real sheet has: four corners, a code and bubbles. */
export function drawSheet(paper: Paper) {
  const { height, width } = PAPERS[paper];

  const corners = [
    { x: EDGE, y: EDGE },
    { x: width - EDGE - MARK, y: EDGE },
    { x: EDGE, y: height - EDGE - MARK },
    { x: width - EDGE - MARK, y: height - EDGE - MARK },
  ];

  const bubbles = BLOCKS.flatMap((left) =>
    Array.from({ length: ROWS }, (_, row) =>
      LETTERS.map((letter, column) => ({
        letter,
        x: left + 12 + column * COLUMN_STEP,
        y: FIRST_ROW + row * ROW_STEP,
      })),
    ).flat(),
  ).filter(({ y }) => y < height - 30);

  const rows = BLOCKS.flatMap((left, block) =>
    Array.from({ length: ROWS }, (_, row) => ({
      size: 4,
      text: String(block * ROWS + row + 1),
      x: left,
      y: FIRST_ROW + row * ROW_STEP,
    })),
  ).filter(({ y }) => y < height - 30);

  const shapes: SheetShapes = {
    labels: [...rows, ...bubbles.map(({ letter, x, y }) => ({ size: 2.6, text: letter, x, y }))],
    outline: bubbles
      .map(
        ({ x, y }) =>
          `M${x - BUBBLE} ${y}a${BUBBLE} ${BUBBLE} 0 1 0 ${BUBBLE * 2} 0a${BUBBLE} ${BUBBLE} 0 1 0 ${-BUBBLE * 2} 0z`,
      )
      .join(""),
    solid: corners.map(({ x, y }) => `M${x} ${y}h${MARK}v${MARK}h-${MARK}z`).join(""),
    words: { height: 24, width: width - 60, x: 30, y: 28 },
  };

  return { bubbles, corners, shapes };
}
