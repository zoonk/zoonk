import { markPath } from "./_utils/mark-path.ts";
import { CORNER_PATTERNS } from "./_utils/mark-shape.ts";
import { type SheetCode, encodeSheetCode } from "./_utils/sheet-code.ts";
import { type Drawing, type DrawnShape, circlePath, rectanglePath } from "./drawing.ts";
import {
  BUBBLE_RADIUS,
  type Box,
  CODE_COLUMNS,
  CODE_ROWS,
  ROW,
  type SheetPage,
} from "./layout-sheet.ts";

const CHOICE_LETTERS = ["A", "B", "C", "D", "E", "F"];
const LETTER_SIZE = 1.9;
const NUMBER_SIZE = 2.4;
const NUMBER_X = 3.5;
const LINE = 0.3;

export function drawSheet({
  code,
  letters = CHOICE_LETTERS,
  page,
}: {
  code: Omit<SheetCode, "page" | "paper">;
  letters?: readonly string[];
  page: SheetPage;
}): Drawing {
  return {
    height: page.height,
    shapes: [
      ...page.corners.map(({ width, x, y }, i) => ({
        ink: "black" as const,
        kind: "fill" as const,
        path: markPath({ pattern: CORNER_PATTERNS[i]!, size: width, x, y }),
      })),
      {
        ink: "black",
        kind: "fill",
        path: codePath({ box: page.code, code: { ...code, page: page.page, paper: page.paper } }),
      },
      {
        ink: "black",
        kind: "line",
        path: page.bubbles
          .flatMap((row) => row.bubbles)
          .map(({ x, y }) => circlePath({ radius: BUBBLE_RADIUS, x, y }))
          .join(""),
        width: LINE,
      },
      ...page.bubbles.flatMap((row): DrawnShape[] => [
        numberText(row),
        ...row.bubbles.map(({ x, y }, i) => ({
          ink: "gray" as const,
          kind: "text" as const,
          size: LETTER_SIZE,
          text: letters[i]!,
          turn: 0,
          x,
          y,
        })),
      ]),
      ...page.written.flatMap((question): DrawnShape[] => [
        numberText(question),
        { ink: "gray", kind: "line", path: rectanglePath(question.box), width: LINE },
      ]),
    ],
    width: page.width,
  };
}

function numberText({ number, words }: { number: number; words: Box }): DrawnShape {
  return {
    ink: "black",
    kind: "text",
    size: NUMBER_SIZE,
    text: String(number),
    turn: 0,
    x: words.x - NUMBER_X,
    y: words.y + ROW / 2,
  };
}

function codePath({ box, code }: { box: Box; code: SheetCode }) {
  const width = box.width / CODE_COLUMNS;
  const height = box.height / CODE_ROWS;

  return encodeSheetCode(code)
    .map((isInk, at) =>
      isInk
        ? rectanglePath({
            height,
            width,
            x: box.x + (at % CODE_COLUMNS) * width,
            y: box.y + Math.floor(at / CODE_COLUMNS) * height,
          })
        : "",
    )
    .join("");
}
