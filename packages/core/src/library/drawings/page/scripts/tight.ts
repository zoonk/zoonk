import { type Finding, drawnWords, isSeen, overlaps, quote } from "./measure";

/**
 * What an art director would circle: words with a line through them, and things that nearly touch.
 * Hints for whoever fixes the drawing, never a reason to refuse it. Runs in the page.
 */
const MOST_WORDS = 24;
const HINT_LENGTH = 32;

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
          tall > 0.5 * Math.min(one.rect.height, other.rect.height) &&
          gap > -1.5 &&
          gap < 4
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

    if (rect.width < 2 || !isSeen(stamp, box, 0.15)) {
      return [];
    }

    const said = quote(stamp.textContent ?? "", HINT_LENGTH);

    const pictures = [...box.querySelectorAll<HTMLElement>("[data-icon]")].filter((picture) => {
      const place = picture.getBoundingClientRect();
      const by = 0.1 * place.width;

      const inner = {
        bottom: place.bottom - by,
        left: place.left + by,
        right: place.right - by,
        top: place.top + by,
      };

      return place.width > 4 && isSeen(picture, box, 0.15) && overlaps(rect, inner, -2);
    });

    return [
      ...words
        .filter((one) => one.stamp !== stamp && overlaps(rect, one.rect, -3))
        .map((one) => `the stamp ${said} nearly touches ${quote(one.text, HINT_LENGTH)}`),
      ...pictures.map(
        (picture) => `the stamp ${said} touches the picture “${picture.dataset.icon}”`,
      ),
    ];
  });
}

/** How many points of a line pass over words it isn't covered by. */
function crossings({
  line,
  words,
}: {
  line: SVGGeometryElement;
  words: readonly PlacedWords[];
}): string[] {
  const matrix = line.getScreenCTM();

  if (!matrix || words.length === 0) {
    return [];
  }

  const long = line.getTotalLength();
  const step = Math.max(2, long / 400);
  const hits = new Map<PlacedWords, number>();

  for (let at = 0; at <= long; at += step) {
    const { x, y } = line.getPointAtLength(at).matrixTransform(matrix);

    for (const one of words) {
      const { bottom, left, right, top } = one.rect;

      if (x < left + 2 || x > right - 2 || y < top + 3 || y > bottom - 3) {
        continue;
      }

      const under = document
        .elementsFromPoint(x, y)
        .find((each) => !isWithin(each, one.parent) && !["text", "tspan"].includes(each.tagName));

      if (under === line) {
        hits.set(one, (hits.get(one) ?? 0) + 1);
      }
    }
  }

  return [...hits].flatMap(([one, times]) => {
    const style = getComputedStyle(one.parent);
    const hasHalo =
      style.paintOrder.startsWith("stroke") && Number.parseFloat(style.strokeWidth) > 2;

    return times * step > 4 && !hasHalo
      ? [`a line goes through the words ${quote(one.text, HINT_LENGTH)}`]
      : [];
  });
}

function crossedLines(box: Element, words: readonly PlacedWords[]): string[] {
  const lines = box.querySelectorAll<SVGGeometryElement>(
    ["line", "path", "polyline", "circle", "ellipse", "rect"].map((tag) => `svg ${tag}`).join(", "),
  );

  return [...lines].flatMap((line) => {
    const style = getComputedStyle(line);

    if (
      style.stroke === "none" ||
      Number.parseFloat(style.strokeWidth) < 0.9 ||
      !isSeen(line, box, 0.15)
    ) {
      return [];
    }

    const whole = line.getBoundingClientRect();
    return crossings({ line, words: words.filter((one) => overlaps(whole, one.rect, -1)) });
  });
}

export function hintsOfPage(): Finding[] {
  return [...document.querySelectorAll<HTMLElement>("[data-picture]")].flatMap((box) => {
    const words = drawnWords(box, 0.15).flatMap(({ parent, rects, text }) =>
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
