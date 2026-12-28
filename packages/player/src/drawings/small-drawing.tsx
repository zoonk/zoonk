import { type DrawingArea } from "@zoonk/core/library/drawings/drawing-contract";
import { type LessonDrawing } from "@zoonk/core/library/drawings/lesson-drawing";
import { cn } from "@zoonk/ui/lib/utils";
import {
  type PaintedShape,
  getCenter,
  getEndPicture,
  getPictureShapes,
} from "./_utils/painted-shapes";
import { toPlainShapes } from "./_utils/plain-shapes";
import { DrawingShapes } from "./drawing-shapes";

export type SmallBox = { height: number; width: number };

const MAP_BOX: SmallBox = { height: 84, width: 148 };
const LEAST_TEXT = 10;
const LEAST_LINE = 0.5;
const MOST_THICKENED = 2;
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

/** Lines keep the drawing's own thickness when it's enlarged, and stay visible when it's small. */
function lineScale(scale: number): number {
  return scale > 1 ? 1 / scale : Math.min(MOST_THICKENED, Math.max(1, LEAST_LINE / scale));
}

/** How a place comes out, at a glance. The words beside it say the same, so screen readers skip it. */
export function SmallDrawing({
  box = MAP_BOX,
  drawing,
  fills = false,
  part,
  place,
}: {
  /** About the room it gets, which says which of its words are big enough to read. */
  box?: SmallBox;
  /** As large as the positioned element around it. */
  fills?: boolean;
  drawing: LessonDrawing;
  part: DrawingArea;
  place: number;
}) {
  const { height, width, x, y } = part;
  const scale = Math.min(box.width / width, box.height / height);
  const viewBox = [x, y, width, height].join(" ");

  const shapes = toPlainShapes(
    drawing,
    getPictureShapes(drawing, getEndPicture(drawing, place)),
  ).filter((shape) => belongs(shape, part, scale));

  return (
    <svg
      aria-hidden="true"
      className={cn("select-none", fills ? "absolute inset-0 size-full" : "max-h-full max-w-full")}
      data-slot="small-drawing"
      viewBox={viewBox}
      {...(!fills && { height: height * scale, width: width * scale })}
    >
      {/* Cuts at the part's own edges, also in a box wider than the part. */}
      <svg height={height} viewBox={viewBox} width={width} x={x} y={y}>
        <DrawingShapes icons={drawing.icons} scale={lineScale(scale)} shapes={shapes} />
      </svg>
    </svg>
  );
}
