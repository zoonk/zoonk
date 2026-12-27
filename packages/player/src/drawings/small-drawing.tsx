import { type DrawingArea } from "@zoonk/core/library/drawings/drawing-contract";
import { type LessonDrawing } from "@zoonk/core/library/drawings/lesson-drawing";
import {
  type PaintedShape,
  getCenter,
  getEndPicture,
  getPictureShapes,
} from "./_utils/painted-shapes";
import { DrawingShapes } from "./drawing-shapes";

/** The room it has on the map; the last question gives it more. */
const MAP_BOX = { height: 84, width: 148 };
const LEAST_TEXT = 10;
/** Lines drawn at less than half their size are thickened, up to twice. */
const LEAST_LINE = 0.5;
/** How far capitals rise over their baseline, as a part of the letters' size. */
const RISE = 0.75;

function holds({ height, width, x, y }: DrawingArea, point: { x: number; y: number }): boolean {
  return point.x > x && point.x < x + width && point.y > y && point.y < y + height;
}

/** Words come whole and big enough to read, or not at all, and an icon mostly outside stays out. */
function belongs(shape: PaintedShape, part: DrawingArea, scale: number): boolean {
  if (shape.detail) {
    return false;
  }

  if (shape.kind === "image") {
    return holds(part, getCenter(shape));
  }

  return (
    shape.kind !== "text" ||
    (shape.size * scale >= LEAST_TEXT &&
      shape.x >= part.x - 1 &&
      shape.x + shape.width <= part.x + part.width + 1 &&
      shape.y <= part.y + part.height &&
      shape.y - shape.size * RISE >= part.y - 1)
  );
}

/** How a place comes out, at a glance. The words beside it say the same, so screen readers skip it. */
export function SmallDrawing({
  box = MAP_BOX,
  drawing,
  part,
  place,
}: {
  box?: { height: number; width: number };
  drawing: LessonDrawing;
  part: DrawingArea;
  place: number;
}) {
  const { height, width, x, y } = part;
  const scale = Math.min(box.width / width, box.height / height);
  const viewBox = [x, y, width, height].join(" ");

  const shapes = getPictureShapes(drawing, getEndPicture(drawing, place)).filter((shape) =>
    belongs(shape, part, scale),
  );

  return (
    <svg
      aria-hidden="true"
      className="max-h-full max-w-full select-none"
      data-slot="small-drawing"
      height={height * scale}
      viewBox={viewBox}
      width={width * scale}
    >
      {/* Cuts at the part's own edges, also in a box wider than the part. */}
      <svg height={height} viewBox={viewBox} width={width} x={x} y={y}>
        <DrawingShapes
          icons={drawing.icons}
          scale={Math.min(2, Math.max(1, LEAST_LINE / scale))}
          shapes={shapes}
        />
      </svg>
    </svg>
  );
}
