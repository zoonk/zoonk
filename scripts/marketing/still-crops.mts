/**
 * Where the stills script cuts a screen: a plate's bottom moved clear of the screen's text and
 * dividers, so a picture never ends halfway through a line.
 */
import { type Page } from "@playwright/test";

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
 *
 * `drawnEnd` is where the last thing drawn inside `within` ends: its lowest line of text, picture,
 * rule or box, without the room the screen keeps under it, such as a lesson's 24px.
 */
export function measureMarks(
  page: Page,
  within?: string,
): Promise<{ drawnEnd: number | null; marks: number[] }> {
  return page.evaluate((selector) => {
    const content = document.querySelector("[data-slot=demo-content]");
    const root = selector ? document.querySelector(selector) : null;
    const top = content?.getBoundingClientRect().top ?? 0;
    const clear = /^rgba\(.*,\s*0\)$|^transparent$/u;

    function textEnds(node: Element) {
      const range = document.createRange();
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      const ends: number[] = [];

      for (let text = walker.nextNode(); text; text = walker.nextNode()) {
        if (text.textContent?.trim()) {
          range.selectNodeContents(text);
          const rects = [...range.getClientRects()].filter((rect) => rect.height > 0);
          ends.push(...rects.map((rect) => rect.bottom - top));
        }
      }

      return ends;
    }

    function measure(node: Element) {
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

      const rules = [
        ...(ruled("Top") ? [rect.top - top] : []),
        ...(ruled("Bottom")
          ? [rect.bottom - Number(style.borderBottomWidth.replace("px", "")) - top]
          : []),
      ];

      const marks = boxed ? [rect.top - top] : rules;

      // A row's fill is often its pseudo-element, which has no box of its own to measure.
      const filled = ["::before", "::after"].some((pseudo) => {
        const fill = getComputedStyle(node, pseudo);
        return fill.content !== "none" && !clear.test(fill.backgroundColor);
      });

      const drawn = marks.length > 0 || filled || node.matches("img, svg, canvas, video");

      return [{ end: drawn && root?.contains(node) ? rect.bottom - top : null, marks }];
    }

    const pieces = [...(content?.querySelectorAll("*") ?? [])].flatMap((node) => measure(node));
    const ends = [...(root ? textEnds(root) : []), ...pieces.flatMap((piece) => piece.end ?? [])];

    return {
      drawnEnd: ends.length > 0 ? Math.max(...ends) : null,
      marks: pieces.flatMap((piece) => piece.marks),
    };
  }, within);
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
