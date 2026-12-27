import "server-only";
import { type DrawingArea, type DrawingBook, type DrawingShape } from "./drawing-contract";
import { edgesOf, endingShapes } from "./drawing-shapes";

const LEAST_SEEN = 0.1;

/** More words than this are a sentence of the example's own, which says nothing about a new one. */
const MOST_LABEL_WORDS = 2;

function isInside(shape: DrawingShape, part: DrawingArea): boolean {
  const { bottom, left, right, top } = edgesOf(shape);

  return (
    right > part.x && left < part.x + part.width && bottom > part.y && top < part.y + part.height
  );
}

function isSentence(shape: DrawingShape): boolean {
  return shape.kind === "text" && shape.text.trim().split(/\s+/u).length > MOST_LABEL_WORDS;
}

/** What's in a picture, whatever order it's painted in. */
function looksOf(book: DrawingBook, { part, place }: { part: DrawingArea; place: number }): string {
  return endingShapes(book, place)
    .filter(
      (shape) =>
        !shape.detail &&
        (shape.opacity ?? 1) > LEAST_SEEN &&
        !isSentence(shape) &&
        isInside(shape, part),
    )
    .map(({ id: _id, ...shape }) => JSON.stringify(shape))
    .toSorted()
    .join(",");
}

/**
 * The endings with their pictures, or none with one when two of them would look the same but for a
 * sentence: a picture that doesn't tell them apart sends the learner to the wrong one.
 */
export function withPictures<Ending extends { part: DrawingArea; place: number }>(
  book: DrawingBook,
  endings: readonly Ending[],
): (Omit<Ending, "part"> & { part?: DrawingArea })[] {
  const looks = new Set(endings.map((ending) => looksOf(book, ending)));

  return looks.size === endings.length
    ? [...endings]
    : endings.map(({ part: _part, ...ending }) => ending);
}
