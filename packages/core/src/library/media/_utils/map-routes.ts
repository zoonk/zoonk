import "server-only";
import { type LessonMap } from "@zoonk/ai/tasks/images/lesson-map-schema";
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

/** A head smaller than this no longer says which way it points. */
const SMALLEST_ARROW = 20;

/** On a short way the head leaves some of the line in sight. */
const ARROW_SHARE = 0.7;
const ROUTE_SAMPLES = 16;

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
  ashore,
  canvas,
  frame,
  route: { arrow, bySea, dashed, points },
}: {
  ashore: MapRoom;
  canvas: Size;
  frame: MapFrame;
  route: Route;
}): LaidRoute {
  const stops = points.flatMap((point) => frame.place(point) ?? []);

  if (bySea && stops.length < points.length) {
    throw new DiagramFlawError("a ship's way leaves the enlarged part: end it inside");
  }

  if (bySea) {
    const way = findSeaRoute({ canvas, land: ashore, stops });
    const line = way.map(({ x, y }) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L");
    return { arrow, dashed, line: `M${line}`, points: way };
  }

  const line = frame.draw({
    coordinates: points.map(({ latitude, longitude }) => [longitude, latitude]),
    type: "LineString",
  });

  return { arrow, dashed, line, points: followGlobe({ frame, points }) };
}

export function boxesOnRoute({ points }: LaidRoute): Box[] {
  return points
    .slice(1)
    .flatMap((to, index) => boxesAlong({ from: points[index] ?? to, to }))
    .map((at) => boxAround({ at, size: { height: LINE_WIDTH, width: LINE_WIDTH } }));
}

function stopAtMark({ from, marks, tip }: { from: Point; marks: readonly Point[]; tip: Point }) {
  const isMarked = marks.some((at) => Math.hypot(at.x - tip.x, at.y - tip.y) < MARK_RADIUS);
  const length = Math.hypot(tip.x - from.x, tip.y - from.y);
  const share = isMarked && length > 0 ? (MARK_RADIUS + BORDER.width) / length : 0;
  return { x: tip.x + (from.x - tip.x) * share, y: tip.y + (from.y - tip.y) * share };
}

export function drawRoute({
  marks,
  route: { arrow, dashed, line: path, points },
}: {
  marks: readonly Point[];
  route: LaidRoute;
}): string {
  const line = `<path d="${path}" ${lineStyle({ dashed })}/>`;
  const end = points.at(-1);

  if (!arrow || !end) {
    return line;
  }

  const distance = ({ x, y }: Point) => Math.hypot(end.x - x, end.y - y);
  const farthest = points.reduce((far, point) => (distance(point) > distance(far) ? point : far));

  // The head points the way the line comes in, which its last few pixels may not show.
  const from = points.findLast((point) => distance(point) >= ARROW_SIZE) ?? farthest;
  const tip = stopAtMark({ from, marks, tip: end });
  const length = Math.hypot(tip.x - farthest.x, tip.y - farthest.y);
  const size = Math.min(ARROW_SIZE, length * ARROW_SHARE);

  if (size < SMALLEST_ARROW) {
    throw new DiagramFlawError(
      "a route is too short to show which way it goes: show it closer, or in an enlarged part",
    );
  }

  return `${line}${drawArrowhead({ from, size, tip })}`;
}
