import "server-only";
import { type DrawingArea, type DrawingBook } from "./drawing-contract";
import { edgesOf, endingShapes } from "./drawing-shapes";

const LEAST_PART = { height: 30, width: 40 } as const;
/** Anything narrower is a line or a mark, which a part never grows to hold. */
const LEAST_THING = 12;
const LEAST_SEEN = 0.1;
const EDGE = 3;
/** How much of a thing has to be in already for the rest of it to come in too. */
const MOSTLY_IN = 0.7;
const MOST_GROWTH = 0.18;
const MOST_WIDER = 1.15;
/** A neighbor that shows only this thin a slice goes out. */
const THIN_SLICE = 0.14;

/**
 * A part whole things fill to its edges: one that's nearly in comes in, and the thin slice of a
 * neighbor goes out.
 */
function trimmed({
  book,
  part,
  places,
}: {
  book: DrawingBook;
  part: DrawingArea;
  places: readonly number[];
}): DrawingArea {
  const seen = places
    .flatMap((place) => endingShapes(book, place))
    .filter((shape) => !shape.detail && shape.kind !== "text" && (shape.opacity ?? 1) > LEAST_SEEN)
    .map((shape) => edgesOf(shape))
    .filter(({ bottom, top }) => bottom > part.y && top < part.y + part.height);

  const right = part.x + part.width;

  const nearlyIn = seen.filter(
    (one) =>
      one.right - one.left > LEAST_THING &&
      Math.min(one.right, right) - Math.max(one.left, part.x) > (one.right - one.left) * MOSTLY_IN,
  );

  const reach = part.width * MOST_GROWTH;

  const wideLeft = Math.max(
    0,
    Math.min(part.x, ...nearlyIn.map(({ left }) => left - EDGE).filter((x) => part.x - x < reach)),
  );

  const wideRight = Math.min(
    book.width,
    Math.max(right, ...nearlyIn.map((one) => one.right + EDGE).filter((x) => x - right < reach)),
  );

  // Not when it would make everything else smaller.
  const [from, until] =
    wideRight - wideLeft <= part.width * MOST_WIDER ? [wideLeft, wideRight] : [part.x, right];

  const slice = (until - from) * THIN_SLICE;

  const left = Math.max(
    from,
    ...seen
      .filter((one) => one.left < from - 1 && one.right > from && one.right < from + slice)
      .map((one) => one.right + 2),
  );

  const end = Math.min(
    until,
    ...seen
      .filter((one) => one.right > until + 1 && one.left < until && one.left > until - slice)
      .map((one) => one.left - 2),
  );

  const [x, width] = end - left > LEAST_PART.width ? [left, end - left] : [from, until - from];

  return {
    height: Math.round(part.height),
    width: Math.round(width),
    x: Math.round(x),
    y: Math.round(part.y),
  };
}

/** A part as the model gave it, inside the drawing and with whole things at its edges. */
export function toPart({
  book,
  places,
  said,
}: {
  book: DrawingBook;
  places: readonly number[];
  said: readonly number[] | undefined;
}): DrawingArea | null {
  const [x = 0, y = 0, width = 0, height = 0] = said ?? [];

  const isPart =
    width >= LEAST_PART.width &&
    height >= LEAST_PART.height &&
    x < book.width - LEAST_PART.height &&
    y < book.height - LEAST_PART.height;

  if (!isPart) {
    return null;
  }

  const [left, top] = [Math.max(0, x), Math.max(0, y)];

  return trimmed({
    book,
    part: {
      height: Math.min(height, book.height - top),
      width: Math.min(width, book.width - left),
      x: left,
      y: top,
    },
    places,
  });
}
