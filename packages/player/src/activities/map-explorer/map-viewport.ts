import { type MapPoint } from "@zoonk/learn/maps/map-viewport";
import { clamp } from "../_utils/snap-value";

const RELAX_ROUNDS = 40;

export function spreadPins({
  distance,
  frame,
  points,
}: {
  distance: number;
  frame: { height: number; width: number };
  points: readonly MapPoint[];
}): MapPoint[] {
  const inset = distance / 2;

  const relax = (current: MapPoint[]): MapPoint[] =>
    current.map((point, index) => {
      const push = current.reduce(
        (total, other, otherIndex) => {
          const [dx, dy] = [point.x - other.x, point.y - other.y];
          const gap = Math.hypot(dx, dy);

          if (otherIndex === index || gap >= distance) {
            return total;
          }

          const [ux, uy] = gap === 0 ? [otherIndex < index ? 1 : -1, 0] : [dx / gap, dy / gap];
          const overlap = (distance - gap) / 2;
          return { x: total.x + ux * overlap, y: total.y + uy * overlap };
        },
        { x: 0, y: 0 },
      );

      return {
        x: clamp(point.x + push.x, inset, frame.width - inset),
        y: clamp(point.y + push.y, inset, frame.height - inset),
      };
    });

  return Array.from({ length: RELAX_ROUNDS }).reduce<MapPoint[]>(
    (current) => relax(current),
    [...points],
  );
}

type MapRegion = { id: string; name: string; tone: string };

const UNTINTED_TONES = new Set(["context", "focus"]);

/**
 * The tinted regions to leave off the map: one whose name was left out and whose tint the legend
 * doesn't explain would read as a stray shape.
 */
export function strayRegions({
  labels,
  legendTones,
  regions,
  spots,
}: {
  labels: readonly { kind: "region" | "street"; text: string }[];
  legendTones: readonly string[];
  regions: readonly MapRegion[];
  spots: readonly (MapPoint | null)[];
}): string[] {
  const unnamed = new Set(
    labels.flatMap((label, index) =>
      label.kind === "region" && spots[index] === null ? [label.text] : [],
    ),
  );

  return regions
    .filter(
      (region) =>
        !UNTINTED_TONES.has(region.tone) &&
        !legendTones.includes(region.tone) &&
        unnamed.has(region.name),
    )
    .map((region) => region.id);
}
