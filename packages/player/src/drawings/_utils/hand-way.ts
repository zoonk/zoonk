import { type Point } from "./drag-way";

/** Where the hand starts, and the two places it goes through before it's back. */
export type HandWay = readonly [Point, Point, Point];

/** Far enough to read as a drag, and too short to say where to stop. */
const MOST_DRAG = 26;

function towards(from: Point, to: Point | undefined): Point {
  if (!to) {
    return from;
  }

  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  const part = distance === 0 ? 0 : Math.min(1, MOST_DRAG / distance);
  return { x: from.x + (to.x - from.x) * part, y: from.y + (to.y - from.y) * part };
}

/** A drag both ways from where it stands, where it can go both ways, so neither is the answer. */
export function getDragHand({
  at,
  handle,
  stops,
}: {
  at: number;
  /** Where the hand holds it, which a knob puts away from its middle. */
  handle: Point;
  stops: readonly Point[];
}): HandWay {
  const stop = Math.round(at);
  const here = stops[stop] ?? handle;

  const shifted = (to: Point | undefined) =>
    to && { x: handle.x + to.x - here.x, y: handle.y + to.y - here.y };

  return [
    handle,
    towards(handle, shifted(stops[stop + 1])),
    towards(handle, shifted(stops[stop - 1])),
  ];
}

/** Over each thing that can be tapped, or over three of them, so none stands out as the answer. */
export function getTapHand(spots: readonly Point[]): HandWay | null {
  const [first] = spots;

  return first
    ? [first, spots[Math.floor(spots.length / 2)] ?? first, spots.at(-1) ?? first]
    : null;
}
