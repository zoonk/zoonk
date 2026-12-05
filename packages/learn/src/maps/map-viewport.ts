export type MapPoint = { x: number; y: number };
export type MapBox = { height: number; width: number; x: number; y: number };

const MIN_ASPECT = 0.62;
export const MAP_MAX_ASPECT = 1.05;
const SPREAD_PADDING = 0.6;
const EDGE_PADDING = 0.06;

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function withAspect(
  box: { height: number; width: number },
  maxAspect: number,
  wantedMinAspect = MIN_ASPECT,
): { height: number; width: number } {
  const aspect = box.height / box.width;
  const minAspect = Math.min(wantedMinAspect, maxAspect);

  if (aspect > maxAspect) {
    return { height: box.height, width: box.height / maxAspect };
  }

  return aspect < minAspect ? { height: box.width * minAspect, width: box.width } : box;
}

/**
 * The part of a drawing to show so every point fits with room around it, no closer than the
 * drawing's detail allows (`maxZoom`) and in a shape a phone can show. `spread` is the share of the
 * points' span added around them: pins need room to spread apart, regions only a margin.
 */
export function fitViewport({
  map,
  maxAspect = MAP_MAX_ASPECT,
  maxZoom,
  minAspect,
  points,
  spread = SPREAD_PADDING,
}: {
  map: { height: number; width: number };
  maxAspect?: number;
  maxZoom: number;
  minAspect?: number;
  points: readonly MapPoint[];
  spread?: number;
}): MapBox {
  if (points.length === 0) {
    return { height: map.height, width: map.width, x: 0, y: 0 };
  }

  const xs = points.map((point) => point.x);
  const ys = points.map((point) => point.y);

  const [left, right, top, bottom] = [
    Math.min(...xs),
    Math.max(...xs),
    Math.min(...ys),
    Math.max(...ys),
  ];

  const edge = Math.max(map.width, map.height) * EDGE_PADDING;

  const wanted = withAspect(
    {
      height: Math.max((bottom - top) * (1 + spread) + edge * 2, map.height / maxZoom),
      width: Math.max((right - left) * (1 + spread) + edge * 2, map.width / maxZoom),
    },
    Math.min(maxAspect, MAP_MAX_ASPECT),
    minAspect,
  );

  const [width, height] = [Math.min(wanted.width, map.width), Math.min(wanted.height, map.height)];
  const [centerX, centerY] = [(left + right) / 2, (top + bottom) / 2];

  return {
    height,
    width,
    x: clamp(centerX - width / 2, 0, map.width - width),
    y: clamp(centerY - height / 2, 0, map.height - height),
  };
}

export function boxCorners(box: MapBox): MapPoint[] {
  return [
    { x: box.x, y: box.y },
    { x: box.x + box.width, y: box.y + box.height },
  ];
}
