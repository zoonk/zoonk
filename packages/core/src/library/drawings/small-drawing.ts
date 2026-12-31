import "server-only";
import { type DrawingArea, type DrawingBook, type DrawingShape } from "./drawing-contract";
import { edgesOf, endingShapes } from "./drawing-shapes";
import { areLong } from "./long-part";
import { escaped, shapeMarkup } from "./shape-markup";

/** The room a small drawing gets in the last question: beside its name, or the whole row when it's long. */
const SMALL_BOX = { height: 104, width: 190 } as const;
const LONG_BOX = { height: 84, width: 294 } as const;

/** An ending's row in the last question, on a phone. */
export const SMALL_CARD_WIDTH = 320;

const LEAST_TEXT = 10;
const RULER_STEP = 20;
const RULER_NUMBER = 40;

const NUMBER_ABOVE = 5;

function marks(long: number): number[] {
  return Array.from(
    { length: Math.floor(long / RULER_STEP) + 1 },
    (_, index) => index * RULER_STEP,
  );
}

function tone(at: number): string {
  return `rgba(200,0,120,${at % RULER_NUMBER === 0 ? "0.22" : "0.08"})`;
}

/** The panel under a ruler, for whoever says which part of it to keep. */
export function onRuler(
  markup: string,
  { height, width }: { height: number; width: number },
): string {
  const label = "position:absolute;font:9px monospace;color:#b0106f";

  const lines = [
    ...marks(width).map(
      (x) =>
        `<div style="position:absolute;left:${String(x)}px;top:0;width:1px;height:${String(height)}px;background:${tone(x)}"></div>${x % RULER_NUMBER === 0 ? `<div style="${label};left:${String(x + 1)}px;top:-13px">${String(x)}</div>` : ""}`,
    ),
    ...marks(height).map(
      (y) =>
        `<div style="position:absolute;left:0;top:${String(y)}px;width:${String(width)}px;height:1px;background:${tone(y)}"></div>${y % RULER_NUMBER === 0 ? `<div style="${label};left:-20px;top:${String(y - NUMBER_ABOVE)}px">${String(y)}</div>` : ""}`,
    ),
  ];

  return `<div style="position:relative;margin-top:10px">${markup}${lines.join("")}</div>`;
}

/** What an app leaves out of a small drawing: what's a detail, too small to read or mostly outside. */
function showsSmall(shape: DrawingShape, part: DrawingArea, scale: number): boolean {
  const { bottom, left, right, top } = edgesOf(shape);
  const [end, floor] = [part.x + part.width, part.y + part.height];

  if (shape.detail) {
    return false;
  }

  if (shape.kind === "text") {
    return (
      shape.size * scale >= LEAST_TEXT &&
      left >= part.x - 1 &&
      right <= end + 1 &&
      top >= part.y - 1 &&
      shape.y <= floor
    );
  }

  if (shape.kind === "image") {
    const [middle, half] = [(left + right) / 2, (top + bottom) / 2];
    return middle > part.x && middle < end && half > part.y && half < floor;
  }

  return true;
}

/** An ending as an app draws it small, with the words that go beside it. */
export function smallCard({
  book,
  part,
  place,
  words,
}: {
  book: DrawingBook;
  part: DrawingArea;
  place: number;
  words: string;
}): string {
  const isLong = areLong([part]);
  const box = isLong ? LONG_BOX : SMALL_BOX;
  const scale = Math.min(box.width / part.width, box.height / part.height);

  const shapes = endingShapes(book, place)
    .filter((shape) => showsSmall(shape, part, scale))
    .map((shape) => shapeMarkup(shape, book));

  const layout = isLong ? "flex-direction:column" : "justify-content:space-between";

  return `<div class="bg-background" style="box-sizing:border-box;width:${String(SMALL_CARD_WIDTH)}px;border:1px solid #ddd;border-radius:12px;padding:12px;display:flex;${layout};gap:12px;font-weight:600;font-size:16px;line-height:1.2"><span>${escaped(words)}</span><svg style="flex-shrink:0" width="${String(part.width * scale)}" height="${String(part.height * scale)}" viewBox="${[part.x, part.y, part.width, part.height].join(" ")}">${shapes.join("")}</svg></div>`;
}
