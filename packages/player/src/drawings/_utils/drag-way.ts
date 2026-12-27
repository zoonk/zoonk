import { mixNumbers } from "./drawing-ink";

export type Point = { x: number; y: number };

function clamp(value: number, max: number): number {
  return Math.min(max, Math.max(0, value));
}

/** The way through a thing's stops, by how far along it is: 2.4 is between the third and the fourth. */
export function pointAlong(stops: readonly Point[], at: number): Point {
  const index = clamp(Math.floor(at), stops.length - 2);
  const [from = { x: 0, y: 0 }, to = from] = [stops[index], stops[index + 1]];

  return { x: mixNumbers(from.x, to.x, at - index), y: mixNumbers(from.y, to.y, at - index) };
}

export function nearestAlong(stops: readonly Point[], point: Point): number {
  const near = stops.slice(0, -1).map((from, index) => {
    const to = stops[index + 1] ?? from;
    const [width, height] = [to.x - from.x, to.y - from.y];
    const length = width ** 2 + height ** 2 || 1;

    const part = clamp(((point.x - from.x) * width + (point.y - from.y) * height) / length, 1);

    return {
      at: index + part,
      far: Math.hypot(point.x - from.x - width * part, point.y - from.y - height * part),
    };
  });

  return near.reduce((best, one) => (one.far < best.far ? one : best), { at: 0, far: Infinity }).at;
}

/** A shorter way is stretched to this under the finger, so each of its stops can be felt. */
const LEAST_REACH = 96;

export function dragAlong({
  at,
  by,
  stops,
}: {
  at: number;
  by: Point;
  stops: readonly Point[];
}): number {
  const [first, last] = [stops[0], stops.at(-1)];

  if (!first || !last) {
    return at;
  }

  const length = Math.hypot(last.x - first.x, last.y - first.y);
  const slow = length > 1 ? Math.min(1, length / LEAST_REACH) : 1;
  const from = pointAlong(stops, at);

  return nearestAlong(stops, { x: from.x + by.x * slow, y: from.y + by.y * slow });
}
