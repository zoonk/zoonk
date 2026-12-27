import "server-only";
import { type LessonMap } from "@zoonk/ai/tasks/images/lesson-map-schema";
import { type GeoPermissibleObjects, geoPath } from "d3-geo";
import { type MapArea, type PackedShape } from "../../../geography/map-areas";
import { createBaseMapProjection } from "../../activities/base-maps/base-map-projection";
import { type Box } from "./picture-labels";

export type MapView = LessonMap["view"];
type Place = { latitude: number; longitude: number };
type Point = { x: number; y: number };

export type MapFrame = {
  box: Box;
  boundsOf: (view: MapView) => Box;
  draw: (shape: GeoPermissibleObjects) => string;
  middleOf: (areas: readonly MapArea[]) => Point | null;
  /** The nearest spot on the map to a place, itself when the map shows it. */
  near: (place: Place) => Point;
  place: (place: Place) => Point | null;
  view: MapView;
};

const FULL_TURN = 360;
const HALF_TURN = 180;
const EDGE_SAMPLES = 24;

/** From here on a view shows most of the world, which one side of the globe can't hold. */
const WORLD_SPAN = 150;

/** Shapes run past the frame, so its edge never shows as one of their borders. */
const BLEED = 40;

/** A view that crosses the 180° meridian counts on past it. */
function readView({ east, north, south, west }: MapView): MapView {
  return { east: east > west ? east : east + FULL_TURN, north, south, west };
}

/** The two ends of the whole world are the same meridian, so an outline keeps just inside them. */
const JUST_INSIDE = 0.001;

function between(from: number, to: number): number[] {
  return Array.from(
    { length: EDGE_SAMPLES + 1 },
    (_, index) => from + ((to - from) * index) / EDGE_SAMPLES,
  );
}

function outlineOf({ north, south, ...sides }: MapView): GeoPermissibleObjects {
  const west = sides.west + JUST_INSIDE;
  const east = sides.east - JUST_INSIDE;

  return {
    coordinates: [
      ...between(west, east).flatMap((longitude) => [
        [longitude, south],
        [longitude, north],
      ]),
      ...between(south, north).flatMap((latitude) => [
        [west, latitude],
        [east, latitude],
      ]),
    ],
    type: "MultiPoint",
  };
}

export function createMapFrame({
  box,
  fit = box,
  view: asked,
}: {
  box: Box;
  fit?: Box;
  view: MapView;
}): MapFrame {
  const view = readView(asked);
  const longitude = (view.west + view.east) / 2;
  const latitude = (view.south + view.north) / 2;
  const isWorld = view.east - view.west > WORLD_SPAN;

  const projection = createBaseMapProjection({
    kind: isWorld ? "equalEarth" : "azimuthalEqualArea",
    rotate: [-longitude, isWorld ? 0 : -latitude, 0],
    scale: 1,
    translate: [0, 0],
  }).fitExtent(
    [
      [fit.x, fit.y],
      [fit.x + fit.width, fit.y + fit.height],
    ],
    outlineOf(view),
  );

  projection.clipExtent([
    [box.x - BLEED, box.y - BLEED],
    [box.x + box.width + BLEED, box.y + box.height + BLEED],
  ]);

  const path = geoPath(projection).digits(1);
  const drawn = new Map<GeoPermissibleObjects, string>();

  const place = (at: Place): Point | null => {
    const point = projection([at.longitude, at.latitude]);

    return point &&
      point[0] >= box.x &&
      point[1] >= box.y &&
      point[0] <= box.x + box.width &&
      point[1] <= box.y + box.height
      ? { x: point[0], y: point[1] }
      : null;
  };

  return {
    boundsOf: (other) => {
      const [[left, top], [right, bottom]] = path.bounds(outlineOf(readView(other)));
      return { height: bottom - top, width: right - left, x: left, y: top };
    },
    box,
    draw: (shape) => {
      const line = drawn.get(shape) ?? path(shape) ?? "";
      drawn.set(shape, line);
      return line;
    },
    middleOf: (areas) => {
      const [x, y] = path.centroid({
        geometries: areas.map(({ geometry }) => geometry),
        type: "GeometryCollection",
      });

      return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
    },
    near: (at) => {
      const [x, y] = projection([at.longitude, at.latitude]) ?? [box.x, box.y];

      return {
        x: Math.min(Math.max(x, box.x), box.x + box.width),
        y: Math.min(Math.max(y, box.y), box.y + box.height),
      };
    },
    place,
    view,
  };
}

/** Whether any of the shape is near the view, so far ones are never unpacked. */
export function isNearView({
  shape: { edges },
  view,
}: {
  shape: PackedShape;
  view: MapView;
}): boolean {
  const width = view.east - view.west;
  const height = view.north - view.south;

  const isAcross = [-FULL_TURN, 0, FULL_TURN].some(
    (turn) => edges.west + turn <= view.east + width && edges.east + turn >= view.west - width,
  );

  return (
    edges.south <= view.north + height &&
    edges.north >= view.south - height &&
    (isAcross || width > HALF_TURN)
  );
}
