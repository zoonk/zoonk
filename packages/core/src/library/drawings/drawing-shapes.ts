import "server-only";
import { type DrawingBook, type DrawingShape } from "./drawing-contract";

/** How far a letter's tail goes under its line, in letter heights. */
const UNDER_LINE = 0.3;

export type Edges = { bottom: number; left: number; right: number; top: number };

/** Its points and handles are enough to know where an outline is. */
function outlineEdges(outline: string): Edges {
  const numbers = (outline.match(/-?\d+(?:\.\d+)?/gu) ?? []).map(Number);
  const across = numbers.filter((_, index) => index % 2 === 0);
  const down = numbers.filter((_, index) => index % 2 === 1);

  return {
    bottom: Math.max(...down),
    left: Math.min(...across),
    right: Math.max(...across),
    top: Math.min(...down),
  };
}

export function edgesOf(shape: DrawingShape): Edges {
  if (shape.kind === "path") {
    return outlineEdges(shape.outline);
  }

  if (shape.kind === "text") {
    return {
      bottom: shape.y + shape.size * UNDER_LINE,
      left: shape.x,
      right: shape.x + shape.width,
      top: shape.y - shape.size,
    };
  }

  return {
    bottom: shape.y + shape.height,
    left: shape.x,
    right: shape.x + shape.width,
    top: shape.y,
  };
}

/** What a place ends in, once its film has run. */
export function endingShapes(book: DrawingBook, place: number): DrawingShape[] {
  const { film, picture } = book.places[place] ?? { film: [], picture: 0 };
  const last = book.pictures[film.at(-1)?.picture ?? picture];

  return (last?.shapes ?? []).flatMap((index) => book.shapes[index] ?? []);
}
