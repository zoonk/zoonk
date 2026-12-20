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

/**
 * Where the last thing drawn inside `selector` ends, in CSS pixels from the content's top: its
 * lowest line of text, picture or box. The room a screen keeps under that, such as a lesson's
 * 24px, is not part of it, so a plate's own margin can follow.
 */
export function measureDrawnEnd(page: Page, selector: string): Promise<number | null> {
  return page.evaluate((within) => {
    const content = document.querySelector("[data-slot=demo-content]");
    const root = document.querySelector(within);
    const top = content?.getBoundingClientRect().top ?? 0;
    const clear = /^rgba\(.*,\s*0\)$|^transparent$/u;
    const range = document.createRange();
    const walker = root ? document.createTreeWalker(root, NodeFilter.SHOW_TEXT) : null;
    const bottoms: number[] = [];

    for (let text = walker?.nextNode(); text; text = walker?.nextNode()) {
      if (text.textContent?.trim()) {
        range.selectNodeContents(text);
        const rects = [...range.getClientRects()].filter((rect) => rect.height > 0);
        bottoms.push(...rects.map((rect) => rect.bottom));
      }
    }

    for (const node of root ? [root, ...root.querySelectorAll("*")] : []) {
      const rect = node.getBoundingClientRect();
      const style = getComputedStyle(node);

      const drawn =
        node.matches("img, svg, canvas, video, hr") ||
        !clear.test(style.backgroundColor) ||
        style.boxShadow !== "none" ||
        ["top", "right", "bottom", "left"].some(
          (side) =>
            Number(style.getPropertyValue(`border-${side}-width`).replace("px", "")) > 0 &&
            !clear.test(style.getPropertyValue(`border-${side}-color`)),
        );

      if (drawn && rect.height > 0 && rect.width > 0 && style.visibility !== "hidden") {
        bottoms.push(rect.bottom);
      }
    }

    return bottoms.length > 0 ? Math.max(...bottoms) - top : null;
  }, selector);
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
