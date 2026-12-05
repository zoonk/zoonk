import { type MapBox, type MapPoint } from "./map-viewport";

/** A region smaller than this on screen, in CSS pixels, can be picked by a tap beside it. */
export const SMALL_REGION_SIZE = 24;

/** How far from a small region's center a tap still picks it, in CSS pixels. */
export const NEAR_TAP_DISTANCE = 22;

/**
 * The region a tap picks: the listed region under the finger wins; otherwise the nearest listed
 * region too small to hit (under `SMALL_REGION_SIZE` on screen) whose center is within
 * `NEAR_TAP_DISTANCE`, so Hawaii or the Federal District can be tapped without zooming. Never an
 * arbitrary neighbor. `regions` are the listed regions' boxes in screen pixels.
 */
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
