import "server-only";
import { type LessonMap } from "@zoonk/ai/tasks/images/lesson-map";
import { geoInterpolate } from "d3-geo";
import { DiagramFlawError } from "./diagram-shapes";
import { type MapFrame } from "./map-frame";
import { BORDER, LINE_WIDTH, drawArrowhead, lineStyle } from "./map-furniture";
import { MARK_RADIUS } from "./map-labels";
import { type MapRoom, boxAround, boxesAlong } from "./map-room";
import { findSeaRoute } from "./map-sea-route";
import { type Box } from "./picture-labels";

type Point = { x: number; y: number };
type Size = { height: number; width: number };
type Route = LessonMap["routes"][number];

/** A route on the picture: `line` is its path, `points` the spots it passes. */
export type LaidRoute = Pick<Route, "arrow" | "dashed"> & { line: string; points: Point[] };

const ARROW_SIZE = 40;
const ROUTE_SAMPLES = 16;

/** The spots along the shortest way over the globe from each point to the next. */
function followGlobe({ frame, points }: { frame: MapFrame; points: Route["points"] }): Point[] {
  return points.slice(1).flatMap((to, index) => {
    const from = points[index] ?? to;
    const along = geoInterpolate([from.longitude, from.latitude], [to.longitude, to.latitude]);

    return Array.from({ length: ROUTE_SAMPLES + 1 }, (_, step) => {
      const [longitude, latitude] = along(step / ROUTE_SAMPLES);
      return frame.place({ latitude, longitude }) ?? [];
    }).flat();
  });
}

export function layRoute({
  canvas,
  frame,
  land,
  route: { arrow, bySea, dashed, points },
}: {
  canvas: Size;
  frame: MapFrame;
  land: MapRoom;
  route: Route;
}): LaidRoute {
  const stops = points.flatMap((point) => frame.place(point) ?? []);

  if (bySea && stops.length < points.length) {
    throw new DiagramFlawError("a ship's way leaves the enlarged part: end it inside");
  }

  if (bySea) {
    const way = findSeaRoute({ canvas, land, stops });
    const line = way.map(({ x, y }) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L");
    return { arrow, dashed, line: `M${line}`, points: way };
  }

  const line = frame.draw({
    coordinates: points.map(({ latitude, longitude }) => [longitude, latitude]),
    type: "LineString",
  });

  return { arrow, dashed, line, points: followGlobe({ frame, points }) };
}

/** Names keep off a route. */
export function boxesOnRoute({ points }: LaidRoute): Box[] {
  return points
    .slice(1)
    .flatMap((to, index) => boxesAlong({ from: points[index] ?? to, to }))
    .map((at) => boxAround({ at, size: { height: LINE_WIDTH, width: LINE_WIDTH } }));
}

/** An arrow that ends on a mark stops at its edge, so its head shows. */
function stopAtMark({ from, marks, tip }: { from: Point; marks: readonly Point[]; tip: Point }) {
  const isMarked = marks.some((at) => Math.hypot(at.x - tip.x, at.y - tip.y) < MARK_RADIUS);
  const length = Math.hypot(tip.x - from.x, tip.y - from.y);
  const share = isMarked && length > 0 ? (MARK_RADIUS + BORDER.width) / length : 0;
  return { x: tip.x + (from.x - tip.x) * share, y: tip.y + (from.y - tip.y) * share };
}

export function drawRoute({
  marks,
  route: { arrow, dashed, line, points },
}: {
  marks: readonly Point[];
  route: LaidRoute;
}): string {
  const tip = points.at(-1);

  // The head points the way the line comes in, which its last few pixels may not show.
  const from = tip && points.findLast(({ x, y }) => Math.hypot(tip.x - x, tip.y - y) >= ARROW_SIZE);

  const head =
    arrow && from && tip
      ? drawArrowhead({ from, size: ARROW_SIZE, tip: stopAtMark({ from, marks, tip }) })
      : "";

  return `<path d="${line}" ${lineStyle({ dashed })}/>${head}`;
}
