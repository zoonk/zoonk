import "server-only";
import { type DrawingBook, type DrawingShape } from "./drawing-contract";
import { pageColorOf } from "./drawing-shapes";
import { findHandles, getOwner } from "./plain-shapes";

/** A handle means nothing in a small drawing, where nothing is dragged, so there it's a detail. */
export function markHandles({
  colors,
  shapes,
  touched,
}: {
  colors: DrawingBook["colors"];
  shapes: readonly DrawingShape[];
  /** The ids of what can be touched. */
  touched: ReadonlySet<string>;
}): DrawingShape[] {
  const handles = findHandles({ isPage: pageColorOf({ colors }), shapes, touchable: touched });

  return shapes.map((shape) =>
    handles.has(getOwner(shape.id)) ? { ...shape, detail: true as const } : shape,
  );
}
