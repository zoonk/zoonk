import "server-only";
import { type DrawingBook, type DrawingShape } from "./drawing-contract";
import { getTouchable, isPageWhite, toPlain } from "./plain-shapes";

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

const HEX = 16;
const FULL = 255;

/** A color of the book by day: its three channels, and how much of it shows from 0 to 1. */
export function dayColorOf(
  { colors }: Pick<DrawingBook, "colors">,
  index: number | undefined,
): readonly [number, number, number, number] {
  const channels = colors[index ?? -1]?.day?.match(/[\da-f]{2}/gu) ?? [];
  const levels = channels.map((channel) => Number.parseInt(channel, HEX));
  const [red = 0, green = 0, blue = 0, opacity = 0] = levels;

  return [red, green, blue, opacity / FULL];
}

/** Whether a color of the book is the page's own. */
export function pageColorOf(book: Pick<DrawingBook, "colors">) {
  return (index: number | undefined): boolean => isPageWhite(dayColorOf(book, index));
}

export function shapesOf(book: DrawingBook, picture: number): DrawingShape[] {
  return (book.pictures[picture]?.shapes ?? []).flatMap((index) => book.shapes[index] ?? []);
}

/** A picture where it's only looked at, as every app draws it. */
export function plainShapesOf(book: DrawingBook, picture: number): DrawingShape[] {
  return toPlain({
    isPage: pageColorOf(book),
    shapes: shapesOf(book, picture),
    touchable: getTouchable(book),
  });
}

/** The picture a place comes to rest on: its film's last, or its own when nothing runs there. */
export function endPicture({ places }: DrawingBook, place: number): number {
  const at = places[place];
  return at?.film.at(-1)?.picture ?? at?.picture ?? 0;
}

/** What a place ends in, once its film has run. */
export function endingShapes(book: DrawingBook, place: number): DrawingShape[] {
  return plainShapesOf(book, endPicture(book, place));
}
