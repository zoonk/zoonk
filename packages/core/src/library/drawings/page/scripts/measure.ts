import { cssNumber } from "./css";
import { textNodesIn } from "./words";

/**
 * What a ruler can say about each picture on the page: words too small, cut, out of the panel or on
 * top of each other, and pictures that don't exist. Runs in the page (`load-scripts.ts`).
 */
export type Finding = { index: number; what: string };
type Edges = Pick<DOMRect, "bottom" | "left" | "right" | "top">;

const LEAST_TEXT = 12.6;
const QUOTE_LENGTH = 40;
const BARELY_SEEN = 0.05;
const HEIGHT_TO_SPARE = 6;
const TOUCHING_WORDS = 1.5;
/** The empty rim a drawn picture has around it. */
const PICTURE_RIM = 0.14;

export function overlaps(a: Edges, b: Edges, by: number): boolean {
  return (
    a.left < b.right - by && b.left < a.right - by && a.top < b.bottom - by && b.top < a.bottom - by
  );
}

export function quote(text: string, length = QUOTE_LENGTH): string {
  return `“${text.trim().replaceAll(/\s+/gu, " ").slice(0, length)}”`;
}

export function isSeen(element: Element, box: Element, least: number): boolean {
  for (let at: Element | null = element; at && at !== box; at = at.parentElement) {
    const style = getComputedStyle(at);

    if (
      Number(style.opacity) < least ||
      style.display === "none" ||
      style.visibility === "hidden"
    ) {
      return false;
    }
  }

  return true;
}

export type DrawnWords = { parent: Element; rects: DOMRect[]; text: string };

export function drawnWords(box: Element, least = BARELY_SEEN): DrawnWords[] {
  return textNodesIn(box).flatMap((node) => {
    const parent = node.parentElement;

    if (!parent || !node.data.trim() || !isSeen(parent, box, least)) {
      return [];
    }

    const range = document.createRange();
    range.selectNodeContents(node);
    const rects = [...range.getClientRects()].filter((rect) => rect.width > 0);
    return rects.length > 0 ? [{ parent, rects, text: node.data }] : [];
  });
}

function scaleOf(element: Element): number {
  const svg = element.closest("svg");

  if (!svg) {
    return 1;
  }

  const { width } = svg.getBoundingClientRect();
  return width / (svg.viewBox.baseVal?.width || width);
}

function measureWords({ frame, words }: { frame: DOMRect; words: DrawnWords }): string[] {
  const { parent, rects, text } = words;
  const style = getComputedStyle(parent);
  const size = cssNumber(style.fontSize) * scaleOf(parent);
  const isCut = parent.scrollWidth > parent.clientWidth + 1;

  const leaves = rects.some(
    (rect) =>
      rect.left < frame.left - 1 ||
      rect.right > frame.right + 1 ||
      rect.top < frame.top - 2 ||
      rect.bottom > frame.bottom + 2,
  );

  return [
    size < LEAST_TEXT && `the words ${quote(text)} are ${size.toFixed(1)} px: 13 is the least`,
    leaves && `the words ${quote(text)} leave the panel`,
    isCut && /hidden|clip/u.test(style.overflowX) && `the words ${quote(text)} are cut`,
  ].filter((what) => what !== false);
}

function measureStamps(box: Element, frame: DOMRect, words: readonly DrawnWords[]): string[] {
  return [...box.querySelectorAll("[data-stamp]")].flatMap((stamp) => {
    const rect = stamp.getBoundingClientRect();
    const said = quote(stamp.textContent ?? "");

    if (rect.width < 2) {
      return [];
    }

    const leaves =
      rect.left < frame.left - 1 ||
      rect.right > frame.right + 1 ||
      rect.top < frame.top - 1 ||
      rect.bottom > frame.bottom + 1;

    return [
      ...(leaves
        ? [
            `the stamp ${said} leaves the panel: it needs ${Math.ceil(rect.width)} × ${Math.ceil(rect.height)}, all of it inside`,
          ]
        : []),
      ...words
        .filter(
          ({ parent, rects }) =>
            !stamp.contains(parent) && rects.some((other) => overlaps(rect, other, 3)),
        )
        .map(({ text }) => `the stamp ${said} is on top of the words ${quote(text)}`),
    ];
  });
}

function measurePictures(box: Element, frame: DOMRect, words: readonly DrawnWords[]): string[] {
  return [...box.querySelectorAll<HTMLElement>("[data-icon]")].flatMap((picture) => {
    const name = picture.dataset.icon ?? "";
    const rect = picture.getBoundingClientRect();

    const inner = {
      bottom: rect.bottom - rect.height * PICTURE_RIM,
      left: rect.left + rect.width * PICTURE_RIM,
      right: rect.right - rect.width * PICTURE_RIM,
      top: rect.top + rect.height * PICTURE_RIM,
    };

    const isOff =
      rect.right < frame.left ||
      rect.left > frame.right ||
      rect.bottom < frame.top ||
      rect.top > frame.bottom;

    return [
      ...("missing" in picture.dataset ? [`there's no picture called “${name}”`] : []),
      ...words
        .filter(({ rects }) => rects.some((other) => overlaps(inner, other, 2)))
        .map(({ text }) => `the words ${quote(text)} are over the picture “${name}”`),
      ...(isOff ? [`the picture “${name}” is off the panel`] : []),
    ];
  });
}

function crossedWords(words: readonly DrawnWords[]): string[] {
  return words.flatMap((one, index) =>
    words
      .slice(index + 1)
      .filter(
        (other) =>
          other.parent !== one.parent &&
          one.rects.some((a) => other.rects.some((b) => overlaps(a, b, TOUCHING_WORDS))),
      )
      .map(
        (other) => `the words ${quote(one.text)} and ${quote(other.text)} are on top of each other`,
      ),
  );
}

/** Called in the page by its name. @public */
export function measurePage({ height, width }: { height: number; width: number }): Finding[] {
  return [...document.querySelectorAll<HTMLElement>("[data-picture]")].flatMap((box) => {
    const frame = box.getBoundingClientRect();
    const words = drawnWords(box);

    const found = [
      ...(frame.height > height + HEIGHT_TO_SPARE
        ? [`it's ${Math.round(frame.height)} high: ${height} is the most`]
        : []),
      ...(box.scrollWidth > width + 1
        ? [`it's ${box.scrollWidth} wide: ${width} is all there is`]
        : []),
      ...words.flatMap((one) => measureWords({ frame, words: one })),
      ...measureStamps(box, frame, words),
      ...crossedWords(words),
      ...measurePictures(box, frame, words),
    ];

    return found.map((what) => ({ index: Number(box.dataset.picture), what }));
  });
}
