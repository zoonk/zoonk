import { type MapPoint } from "@zoonk/learn/maps/map-viewport";
import { clamp } from "@zoonk/utils/clamp";
import { LABEL_CLEARANCE } from "../_utils/drawing-label";

export type MapLabelSpot = {
  positions?: readonly MapPoint[];
  angle: number;
  kind: "region" | "street";
  text: string;
  width: number;
  height: number;
  priority?: boolean;
  question?: boolean;
} & MapPoint;
const LABEL_HALO = 1.5;
export const MAP_PIN_RADIUS = 20;
const HALF_TURN = 180;
const MAP_STREET_SAMPLE_STEP = 4;
const MAX_STREET_OFFSET = 40;

function axes(label: MapLabelSpot): readonly [MapPoint, MapPoint] {
  const angle = (label.angle * Math.PI) / HALF_TURN;

  return [
    { x: Math.cos(angle), y: Math.sin(angle) },
    { x: -Math.sin(angle), y: Math.cos(angle) },
  ];
}

export function labelProjection(label: MapLabelSpot, axis: MapPoint): number {
  const [along, across] = axes(label);

  return (
    (label.width / 2 + LABEL_HALO) * Math.abs(along.x * axis.x + along.y * axis.y) +
    (label.height / 2 + LABEL_HALO) * Math.abs(across.x * axis.x + across.y * axis.y)
  );
}

function pathDistance(point: MapPoint, path: readonly MapPoint[]): number {
  return Math.min(
    ...path.map((from, index) => {
      const to = path[index + 1] ?? from;
      const dx = to.x - from.x;
      const dy = to.y - from.y;

      const t =
        dx === 0 && dy === 0
          ? 0
          : clamp(((point.x - from.x) * dx + (point.y - from.y) * dy) / (dx * dx + dy * dy), 0, 1);

      return Math.hypot(point.x - from.x - t * dx, point.y - from.y - t * dy);
    }),
  );
}

export function besideOwnStreet(
  label: MapLabelSpot,
  streets: readonly (readonly MapPoint[])[],
): boolean {
  if (label.kind !== "street") {
    return true;
  }

  const path = label.positions ?? [];
  const distance = pathDistance(label, path);

  return (
    distance <= MAX_STREET_OFFSET &&
    streets.every(
      (other) =>
        (other.length === path.length &&
          other.every(
            (point, index) => point.x === path[index]?.x && point.y === path[index]?.y,
          )) ||
        distance + label.height / 2 <= pathDistance(label, other),
    )
  );
}

export function streetCandidates(label: MapLabelSpot): MapPoint[] {
  const [, normal] = axes(label);

  const offset = Math.min(
    MAX_STREET_OFFSET,
    labelProjection(label, normal) + MAP_PIN_RADIUS + LABEL_CLEARANCE,
  );

  const offsets = [
    0,
    -offset,
    offset,
    ...Array.from(
      { length: MAX_STREET_OFFSET / MAP_STREET_SAMPLE_STEP },
      (_, index) => (index + 1) * MAP_STREET_SAMPLE_STEP,
    ).flatMap((across) => [-across, across]),
  ];

  return (label.positions ?? []).flatMap((from, index, path) => {
    const to = path[index + 1] ?? from;

    const steps = Math.max(
      1,
      Math.ceil(Math.hypot(to.x - from.x, to.y - from.y) / MAP_STREET_SAMPLE_STEP),
    );

    return Array.from({ length: steps }, (_, step) => step / steps)
      .map((t) => ({ x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }))
      .flatMap((point) =>
        offsets.map((across) => ({
          x: point.x + normal.x * across,
          y: point.y + normal.y * across,
        })),
      );
  });
}
