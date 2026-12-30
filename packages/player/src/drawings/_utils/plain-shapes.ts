import { type DrawingBook } from "@zoonk/core/library/drawings/drawing-contract";
import { getTouchable, isPageWhite, toPlain } from "@zoonk/core/library/drawings/plain-shapes";
import { type Ink } from "./drawing-ink";
import { type PaintedShape } from "./painted-shapes";

const touchable = new WeakMap<DrawingBook, ReadonlySet<string>>();

function readTouchable(drawing: DrawingBook): ReadonlySet<string> {
  const known = touchable.get(drawing);

  if (known) {
    return known;
  }

  const ids = getTouchable(drawing);
  touchable.set(drawing, ids);
  return ids;
}

/** The drawing where it's only looked at. */
export function toPlainShapes(
  drawing: DrawingBook,
  shapes: readonly PaintedShape[],
): readonly PaintedShape[] {
  return toPlain({
    isPage: (ink: Ink | undefined) => ink !== undefined && isPageWhite(ink.day),
    shapes,
    touchable: readTouchable(drawing),
  });
}
