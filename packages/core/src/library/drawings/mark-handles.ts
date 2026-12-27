import "server-only";
import { type DrawingBook, type DrawingShape } from "./drawing-contract";

const WHITE = "#ffffffff";

type Box = Extract<DrawingShape, { kind: "box" }>;

function isDisc({ height, round = 0, width }: Box): boolean {
  return Math.abs(width - height) < 2 && round >= width / 2 - 1;
}

function ownerOf({ id }: DrawingShape): string {
  return id.split("/")[0] ?? id;
}

/** A white disc with, at most, arrows on it says only that it can be dragged. */
function isHandle(parts: readonly DrawingShape[], colors: DrawingBook["colors"]): boolean {
  const boxes = parts.filter((part) => part.kind === "box");

  return (
    parts.every(({ kind }) => kind === "box" || kind === "path") &&
    boxes.every((box) => isDisc(box)) &&
    boxes.some(({ fill }) => fill !== undefined && colors[fill]?.day === WHITE)
  );
}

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
  const byOwner = Map.groupBy(shapes, ownerOf);

  const handles = new Set(
    [...byOwner]
      .filter(([id, parts]) => touched.has(id) && isHandle(parts, colors))
      .map(([id]) => id),
  );

  return shapes.map((shape) =>
    handles.has(ownerOf(shape)) ? { ...shape, detail: true as const } : shape,
  );
}
