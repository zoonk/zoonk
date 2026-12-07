import { type MapBox, type MapPoint } from "./map-viewport";

const SMALL_REGION_SIZE = 24;

const NEAR_TAP_DISTANCE = 22;

export function pickMapRegion({
  hitId,
  point,
  regions,
}: {
  hitId: string | null;
  point: MapPoint;
  regions: readonly { box: MapBox; id: string }[];
}): string | null {
  if (hitId && regions.some((region) => region.id === hitId)) {
    return hitId;
  }

  const near = regions
    .filter(({ box }) => Math.max(box.width, box.height) < SMALL_REGION_SIZE)
    .map(({ box, id }) => ({
      distance: Math.hypot(box.x + box.width / 2 - point.x, box.y + box.height / 2 - point.y),
      id,
    }))
    .filter((region) => region.distance <= NEAR_TAP_DISTANCE)
    .toSorted((a, b) => a.distance - b.distance);

  return near[0]?.id ?? null;
}
