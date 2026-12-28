import { type DrawingBook } from "@zoonk/core/library/drawings/drawing-contract";
import { type Ink } from "./drawing-ink";
import { type PaintedShape, type PaintedShapeOf, getOwner } from "./painted-shapes";

const WHITE = 250;

/** The page's own color, which a card on the drawing is filled with. */
function isPageColor(ink: Ink | undefined): boolean {
  return ink !== undefined && ink.day[3] === 1 && ink.day.slice(0, 3).every((one) => one >= WHITE);
}

const touchable = new WeakMap<DrawingBook, ReadonlySet<string>>();

function getTouchable(drawing: DrawingBook): ReadonlySet<string> {
  const known = touchable.get(drawing);

  if (known) {
    return known;
  }

  const ids = new Set(drawing.places.flatMap(({ moves }) => moves.map(({ id }) => id)));
  touchable.set(drawing, ids);
  return ids;
}

function isRound({ height, round = 0, width }: PaintedShapeOf<"box">): boolean {
  return Math.abs(width - height) < 2 && round >= width / 2 - 1;
}

/** Handles with nothing of their own to show: a white disc with, at most, arrows on it. */
function findHandles(ids: ReadonlySet<string>, shapes: readonly PaintedShape[]): Set<string> {
  const own = Map.groupBy(
    shapes.filter((shape) => ids.has(getOwner(shape.id))),
    (shape) => getOwner(shape.id),
  );

  const handles = [...own].filter(
    ([, parts]) =>
      parts.every(({ kind }) => kind === "box" || kind === "path") &&
      parts.some((part) => part.kind === "box" && isPageColor(part.fill) && isRound(part)) &&
      parts.every((part) => part.kind !== "box" || isRound(part)),
  );

  return new Set(handles.map(([id]) => id));
}

/**
 * The drawing where it's only looked at. A handle isn't drawn, and the card around a value that's set
 * later on loses its line and stays as plain words, so nobody takes either for something that answers.
 */
export function toPlainShapes(
  drawing: DrawingBook,
  shapes: readonly PaintedShape[],
): readonly PaintedShape[] {
  const ids = getTouchable(drawing);
  const handles = findHandles(ids, shapes);

  return shapes
    .filter((shape) => !handles.has(getOwner(shape.id)))
    .map((shape) =>
      shape.kind === "box" && !shape.dash && isPageColor(shape.fill) && ids.has(getOwner(shape.id))
        ? { ...shape, stroke: undefined }
        : shape,
    );
}
