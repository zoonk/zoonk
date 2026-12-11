/**
 * Where the stills script cuts a screen: a hero's bottom and a card's square, each moved clear of
 * the screen's text, so a picture never ends halfway through a line.
 */
import { type Page } from "@playwright/test";
import sharp from "sharp";

/** Device pixels for each CSS pixel of a capture. */
export const SCALE = 2;

/** A card is at most this wide on a 2x screen, so its square is saved at that size. */
export const DETAIL_PIXELS = 720;

/** Room around a screen's marked detail in its card's square, in CSS pixels. */
const DETAIL_PADDING = 16;

/** The smallest square a card shows, so a small detail isn't blown up past the screen's own type. */
const DETAIL_MIN_SIDE = 220;

const WHITE = 255;

type Box = { height: number; left: number; top: number; width: number };

/** A line of the screen's text, or a small piece drawn as a box (a key, a button, a chip), from the content's top. */
type Line = { bottom: number; top: number };

/** Pieces up to this tall count as a line; a taller picture may be cut, or an edge would skip most of a screen. */
const LINE_MAX_HEIGHT = 48;

const BOXED = "kbd, button, input, textarea, svg, img, [role=button], [data-slot=badge]";

function cutBy({ edge, lines }: { edge: number; lines: readonly Line[] }) {
  return lines.filter((line) => line.top < edge && line.bottom > edge);
}

/** The edge moved up above any line it would cut through. */
export function clearBelow({ edge, lines }: { edge: number; lines: readonly Line[] }): number {
  const cut = cutBy({ edge, lines });

  return cut.length > 0
    ? clearBelow({ edge: Math.min(...cut.map((line) => line.top)), lines })
    : edge;
}

/** The edge moved down below any line it would cut through. */
function clearAbove({ edge, lines }: { edge: number; lines: readonly Line[] }): number {
  const cut = cutBy({ edge, lines });

  return cut.length > 0
    ? clearAbove({ edge: Math.max(...cut.map((line) => line.bottom)), lines })
    : edge;
}

/** Every line of the demo content's text and its small boxed pieces, in CSS pixels from the content's top. */
export function measureLines(page: Page): Promise<Line[]> {
  return page.evaluate(
    ({ boxed, maxHeight }) => {
      const content = document.querySelector("[data-slot=demo-content]");
      const top = content?.getBoundingClientRect().top ?? 0;
      const walker = content ? document.createTreeWalker(content, NodeFilter.SHOW_TEXT) : null;
      const range = document.createRange();
      const lines: { bottom: number; top: number }[] = [];

      for (let text = walker?.nextNode(); text; text = walker?.nextNode()) {
        if (text.textContent?.trim()) {
          range.selectNodeContents(text);

          const rects = [...range.getClientRects()].filter((rect) => rect.height > 0);
          lines.push(...rects.map((rect) => ({ bottom: rect.bottom - top, top: rect.top - top })));
        }
      }

      for (const piece of content?.querySelectorAll(boxed) ?? []) {
        const rect = piece.getBoundingClientRect();

        if (rect.height > 0 && rect.height <= maxHeight) {
          lines.push({ bottom: rect.bottom - top, top: rect.top - top });
        }
      }

      return lines;
    },
    { boxed: BOXED, maxHeight: LINE_MAX_HEIGHT },
  );
}

/**
 * Where each divider and box starts, in CSS pixels from the content's top: a row's rule (a top or
 * bottom border with no side borders), a thin line drawn as a fill, and the top of anything drawn
 * as a box (a fill, a shadow, an outline). A cut stops above the first one under what it keeps, so
 * a plate never ends on a lone hairline or the top of a row it doesn't show.
 */
export function measureMarks(page: Page): Promise<number[]> {
  return page.evaluate(() => {
    const content = document.querySelector("[data-slot=demo-content]");
    const top = content?.getBoundingClientRect().top ?? 0;
    const clear = /^rgba\(.*,\s*0\)$|^transparent$/u;

    return [...(content?.querySelectorAll("*") ?? [])].flatMap((node) => {
      const rect = node.getBoundingClientRect();
      const style = getComputedStyle(node);

      const ruled = (side: "Bottom" | "Left" | "Right" | "Top") =>
        Number(style.getPropertyValue(`border-${side.toLowerCase()}-width`).replace("px", "")) >
          0 && !clear.test(style.getPropertyValue(`border-${side.toLowerCase()}-color`));

      if (rect.height === 0 || rect.width === 0 || style.visibility === "hidden") {
        return [];
      }

      const boxed =
        node.tagName === "HR" ||
        ruled("Left") ||
        ruled("Right") ||
        !clear.test(style.backgroundColor) ||
        style.boxShadow !== "none";

      if (boxed) {
        return [rect.top - top];
      }

      return [
        ...(ruled("Top") ? [rect.top - top] : []),
        ...(ruled("Bottom")
          ? [rect.bottom - Number(style.borderBottomWidth.replace("px", "")) - top]
          : []),
      ];
    });
  });
}

/** A cut moved up above the first divider or box that starts under the last thing it keeps. */
export function clearMarks({
  edge,
  kept,
  marks,
}: {
  edge: number;
  kept: number;
  marks: readonly number[];
}): number {
  return Math.min(edge, ...marks.filter((mark) => mark >= kept && mark < edge));
}

/** Where `size` starts so it covers `start` to `start + length` centered, inside `0` to `limit`. */
function centered({
  length,
  limit,
  size,
  start,
}: Record<"length" | "limit" | "size" | "start", number>) {
  return Math.min(
    Math.max(0, Math.round(start + length / 2 - size / 2)),
    Math.max(0, limit - size),
  );
}

/**
 * The square a card shows: the screen's marked detail (the score band, the two fighters) and what
 * follows it, or the screen's top when it marks none. A square taller than what it keeps goes on
 * in the screen's own background, so a card never stretches it.
 */
export async function cropDetail({
  detail,
  image,
  lines,
}: {
  detail: Box | null;
  image: Buffer;
  lines: readonly Line[];
}) {
  const { height, width } = await sharp(image).metadata();
  const scaled = lines.map((line) => ({ bottom: line.bottom * SCALE, top: line.top * SCALE }));
  const box = detail ?? { height: width / SCALE, left: 0, top: 0, width: width / SCALE };
  const wanted = Math.max(box.width, box.height) + DETAIL_PADDING * 2;
  const side = Math.min(width, Math.round(Math.max(wanted, DETAIL_MIN_SIDE) * SCALE));
  const kept = Math.min(side, height);

  const left = centered({
    length: box.width * SCALE,
    limit: width,
    size: side,
    start: box.left * SCALE,
  });

  // From just above the detail, so what's under it fills the square, never what's over it.
  const from = Math.min(
    Math.max(0, Math.round((box.top - DETAIL_PADDING) * SCALE)),
    Math.max(0, height - kept),
  );

  const top = Math.round(clearAbove({ edge: from, lines: scaled }));
  const shown = Math.round(clearBelow({ edge: Math.min(top + kept, height), lines: scaled })) - top;

  const { data } = await sharp(image)
    .extract({ height: 1, left: 0, top: height - 1, width: 1 })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const [red = WHITE, green = WHITE, blue = WHITE] = data;

  // sharp resizes before it extends, so the square is made first and resized after.
  const square = await sharp(image)
    .extract({ height: shown, left, top, width: side })
    .extend({ background: `rgb(${red}, ${green}, ${blue})`, bottom: side - shown })
    .toBuffer();

  return sharp(square).resize(DETAIL_PIXELS, DETAIL_PIXELS).toBuffer();
}
