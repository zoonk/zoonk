import { cssNumber } from "./css";
import { type Finding, drawnWords, isSeen, overlaps, quote } from "./measure";

/**
 * What an art director would circle: words with a line through them, and things that nearly touch.
 * Hints for whoever fixes the drawing, never a reason to refuse it. Runs in the page.
 */
const MOST_WORDS = 24;
const HINT_LENGTH = 32;
/** Fainter than this, nobody notices it. */
const LEAST_SEEN = 0.15;
/** Words this close, and level with each other, read as one. */
const CLOSE_WORDS = { from: -1.5, to: 4 };
const LEVEL_WORDS = 0.5;
/** The room a stamp needs around it. */
const STAMP_ROOM = { pictures: 2, words: 3 };
/** The empty rim a drawn picture has around it. */
const PICTURE_EDGE = 0.1;
const LEAST_PICTURE = 4;
const LEAST_LINE = 0.9;
/** How far into a word's box a line has to be: its letters don't fill it. */
const WORD_SIDES = 2;
const WORD_ENDS = 3;
const LEAST_CROSSING = 4;
const LEAST_STEP = 2;
const MOST_POINTS = 400;

type PlacedWords = { parent: Element; rect: DOMRect; stamp: Element | null; text: string };

function isWithin(a: Element, b: Element): boolean {
  return a === b || a.contains(b) || b.contains(a);
}

function readsAsOne(words: readonly PlacedWords[]): string[] {
  return words.flatMap((one) =>
    words
      .filter((other) => {
        const tall =
          Math.min(one.rect.bottom, other.rect.bottom) - Math.max(one.rect.top, other.rect.top);

        const gap = other.rect.left - one.rect.right;

        return (
          other !== one &&
          !isWithin(one.parent, other.parent) &&
          tall > LEVEL_WORDS * Math.min(one.rect.height, other.rect.height) &&
          gap > CLOSE_WORDS.from &&
          gap < CLOSE_WORDS.to
        );
      })
      .map(
        (other) =>
          `${quote(one.text, HINT_LENGTH)} and ${quote(other.text, HINT_LENGTH)} nearly touch and read as one`,
      ),
  );
}

function crowdedStamps(box: Element, words: readonly PlacedWords[]): string[] {
  return [...box.querySelectorAll("[data-stamp]")].flatMap((stamp) => {
    const rect = stamp.getBoundingClientRect();

    if (rect.width < 2 || !isSeen(stamp, box, LEAST_SEEN)) {
      return [];
    }

    const said = quote(stamp.textContent ?? "", HINT_LENGTH);

    const pictures = [...box.querySelectorAll<HTMLElement>("[data-icon]")].filter((picture) => {
      const place = picture.getBoundingClientRect();
      const by = PICTURE_EDGE * place.width;

      const inner = {
        bottom: place.bottom - by,
        left: place.left + by,
        right: place.right - by,
        top: place.top + by,
      };

      return (
        place.width > LEAST_PICTURE &&
        isSeen(picture, box, LEAST_SEEN) &&
        overlaps(rect, inner, -STAMP_ROOM.pictures)
      );
    });

    return [
      ...words
        .filter((one) => one.stamp !== stamp && overlaps(rect, one.rect, -STAMP_ROOM.words))
        .map((one) => `the stamp ${said} nearly touches ${quote(one.text, HINT_LENGTH)}`),
      ...pictures.map(
        (picture) => `the stamp ${said} touches the picture “${picture.dataset.icon}”`,
      ),
    ];
  });
}

function isInside({ x, y }: DOMPoint, { bottom, left, right, top }: DOMRect): boolean {
  return (
    x >= left + WORD_SIDES &&
    x <= right - WORD_SIDES &&
    y >= top + WORD_ENDS &&
    y <= bottom - WORD_ENDS
  );
}

/** What's drawn at a point, words and what holds these ones aside. */
function drawnUnder({ x, y }: DOMPoint, words: PlacedWords): Element | undefined {
  return document
    .elementsFromPoint(x, y)
    .find((one) => !isWithin(one, words.parent) && !["text", "tspan"].includes(one.tagName));
}

function pointsAlong(line: SVGGeometryElement, step: number): DOMPoint[] {
  const matrix = line.getScreenCTM();

  if (!matrix) {
    return [];
  }

  const length = line.getTotalLength();
  const points: DOMPoint[] = [];

  for (let at = 0; at <= length; at += step) {
    points.push(line.getPointAtLength(at).matrixTransform(matrix));
  }

  return points;
}

function hasHalo({ parent }: PlacedWords): boolean {
  const style = getComputedStyle(parent);
  return style.paintOrder.startsWith("stroke") && cssNumber(style.strokeWidth) > 2;
}

/** The words a line passes over for long enough to see, unless something covers it there. */
function crossings(line: SVGGeometryElement, words: readonly PlacedWords[]): string[] {
  if (words.length === 0) {
    return [];
  }

  const step = Math.max(LEAST_STEP, line.getTotalLength() / MOST_POINTS);

  // In the order the line reaches them.
  const crossed = new Map<PlacedWords, number>();

  for (const point of pointsAlong(line, step)) {
    for (const one of words) {
      if (isInside(point, one.rect) && drawnUnder(point, one) === line) {
        crossed.set(one, (crossed.get(one) ?? 0) + 1);
      }
    }
  }

  return [...crossed].flatMap(([one, times]) =>
    times * step > LEAST_CROSSING && !hasHalo(one)
      ? [`a line goes through the words ${quote(one.text, HINT_LENGTH)}`]
      : [],
  );
}

function crossedLines(box: Element, words: readonly PlacedWords[]): string[] {
  const lines = box.querySelectorAll<SVGGeometryElement>(
    ["line", "path", "polyline", "circle", "ellipse", "rect"].map((tag) => `svg ${tag}`).join(", "),
  );

  return [...lines].flatMap((line) => {
    const style = getComputedStyle(line);

    if (
      style.stroke === "none" ||
      cssNumber(style.strokeWidth) < LEAST_LINE ||
      !isSeen(line, box, LEAST_SEEN)
    ) {
      return [];
    }

    const whole = line.getBoundingClientRect();

    return crossings(
      line,
      words.filter((one) => overlaps(whole, one.rect, -1)),
    );
  });
}

/** Called in the page by its name. @public */
export function hintsOfPage(): Finding[] {
  return [...document.querySelectorAll<HTMLElement>("[data-picture]")].flatMap((box) => {
    const words = drawnWords(box, LEAST_SEEN).flatMap(({ parent, rects, text }) =>
      rects.map((rect) => ({ parent, rect, stamp: parent.closest("[data-stamp]"), text })),
    );

    const found = [
      ...readsAsOne(words),
      ...crowdedStamps(box, words),
      ...crossedLines(box, words),
      ...(words.length > MOST_WORDS
        ? [`${words.length} separate words and numbers: more than anybody reads`]
        : []),
    ];

    return found.map((what) => ({ index: Number(box.dataset.picture), what }));
  });
}
