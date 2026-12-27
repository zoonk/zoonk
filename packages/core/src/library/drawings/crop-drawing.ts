import "server-only";
import { type DrawingArea, type DrawingBook } from "./drawing-contract";
import { type Edges, edgesOf, endingShapes } from "./drawing-shapes";

const LEAST_PART = { height: 30, width: 40 } as const;
/** Anything narrower is a line or a mark, which a part never grows to hold. */
const LEAST_THING = 12;
const LEAST_SEEN = 0.1;
const EDGE = 3;
/** How much of a thing has to be in already, each way, for the rest of it to come in too. */
const PARTLY_IN = 0.4;
/** Past this, everything else would get too small. */
const MOST_GROWTH = 1.3;
/** A neighbor that shows only this thin a slice goes out. */
const THIN_SLICE = 0.14;

function insideOf([from, to]: [number, number], [start, end]: [number, number]): number {
  return (Math.min(to, end) - Math.max(from, start)) / (to - from);
}

function isPartlyIn(one: Edges, part: Edges): boolean {
  return (
    insideOf([one.left, one.right], [part.left, part.right]) >= PARTLY_IN &&
    insideOf([one.top, one.bottom], [part.top, part.bottom]) >= PARTLY_IN
  );
}

/** Makes room for each thing an edge cuts, the least cut first, while the part doesn't grow too much. */
function holdWhole({
  book,
  part,
  seen,
}: {
  book: DrawingBook;
  part: Edges;
  seen: readonly Edges[];
}): Edges {
  const things = seen.filter(
    ({ bottom, left, right, top }) => right - left > LEAST_THING && bottom - top > LEAST_THING,
  );

  const hold = (held: Edges): Edges => {
    const next = things
      .filter((one) => isPartlyIn(one, held))
      .map((one) => ({
        bottom: Math.min(book.height, Math.max(held.bottom, one.bottom + EDGE)),
        left: Math.max(0, Math.min(held.left, one.left - EDGE)),
        right: Math.min(book.width, Math.max(held.right, one.right + EDGE)),
        top: Math.max(0, Math.min(held.top, one.top - EDGE)),
      }))
      .map((one) => ({ ...one, grown: sizeOf(one) - sizeOf(held) }))
      .filter(
        (one) =>
          one.grown > 0 &&
          one.right - one.left <= (part.right - part.left) * MOST_GROWTH &&
          one.bottom - one.top <= (part.bottom - part.top) * MOST_GROWTH,
      )
      .toSorted((one, other) => one.grown - other.grown)[0];

    return next ? hold(next) : held;
  };

  return hold(part);
}

function sizeOf({ bottom, left, right, top }: Edges): number {
  return right - left + (bottom - top);
}

/**
 * A part whole things fill to its edges: one that an edge cuts comes in, and the thin slice of a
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
  const all = places
    .flatMap((place) => endingShapes(book, place))
    .filter((shape) => !shape.detail && shape.kind !== "text" && (shape.opacity ?? 1) > LEAST_SEEN)
    .map((shape) => edgesOf(shape))
    // Only what's on the drawing counts: nothing can make room for what's past its edge.
    .map((one) => ({
      ...one,
      left: Math.max(0, one.left),
      right: Math.min(book.width, one.right),
    }));

  const {
    bottom,
    left: from,
    right: until,
    top,
  } = holdWhole({
    book,
    part: { bottom: part.y + part.height, left: part.x, right: part.x + part.width, top: part.y },
    seen: all,
  });

  const seen = all.filter((one) => one.bottom > top && one.top < bottom);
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
    height: Math.round(bottom - top),
    width: Math.round(width),
    x: Math.round(x),
    y: Math.round(top),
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
