import "server-only";
import { type LessonMap } from "@zoonk/ai/tasks/images/lesson-map";
import { geoArea, geoBounds } from "d3-geo";
import { type Polygon } from "geojson";
import { type MapArea, loadCountries, loadRegions } from "../../../geography/map-areas";
import { type MapView } from "./map-frame";
import { isRegionCode } from "./map-ground";

const FULL_TURN = 360;

const EDGE_SHARE = 0.03;

/** The room an enlarged place keeps around it for its neighbors' names, as a share of its longer side. */
const INSET_MARGIN = 0.6;

function toView([[west, south], [east, north]]: MapArea["bounds"]): MapView {
  return { east: east < west ? east + FULL_TURN : east, north, south, west };
}

/** The edges of a place's largest piece: the mainland, never its far islands or territories. */
function readMainland({ geometry }: MapArea): MapView {
  const pieces = geometry.coordinates.map((coordinates): Polygon => ({
    coordinates,
    type: "Polygon",
  }));

  const [mainland] = pieces.toSorted((a, b) => geoArea(b) - geoArea(a));
  return toView(geoBounds(mainland ?? geometry));
}

function join(views: readonly MapView[]): MapView {
  return {
    east: Math.max(...views.map(({ east }) => east)),
    north: Math.max(...views.map(({ north }) => north)),
    south: Math.min(...views.map(({ south }) => south)),
    west: Math.min(...views.map(({ west }) => west)),
  };
}

function grow({ by, view }: { by: number; view: MapView }): MapView {
  return {
    east: view.east + by,
    north: view.north + by,
    south: view.south - by,
    west: view.west - by,
  };
}

async function readPlaces(codes: readonly string[]): Promise<MapArea[]> {
  const [countries, regions] = await Promise.all([
    loadCountries({ isWide: false }),
    codes.some((code) => isRegionCode(code)) ? loadRegions() : [],
  ]);

  return [...countries, ...regions].filter(({ code }) => codes.includes(code));
}

function turnToward({ longitude, view }: { longitude: number; view: MapView }): number {
  const middle = (view.west + view.east) / 2;
  return longitude + Math.round((middle - longitude) / FULL_TURN) * FULL_TURN;
}

/** The view asked for, wide enough for every spot it marks and for each place it could show whole. */
export async function readView({
  labels,
  marks,
  routes,
  view: asked,
}: LessonMap): Promise<MapView> {
  const view = {
    east: asked.east > asked.west ? asked.east : asked.east + FULL_TURN,
    north: Math.max(asked.north, asked.south),
    south: Math.min(asked.north, asked.south),
    west: asked.west,
  };

  const codes = labels.flatMap(({ inInset, place }) =>
    place.kind === "area" && !inInset ? place.codes : [],
  );

  const spots = [
    ...labels.flatMap(({ inInset, place }) =>
      place.kind === "point" ? [{ ...place, inInset }] : [],
    ),
    ...marks,
    ...routes.flatMap(({ inInset, points }) => points.map((point) => ({ ...point, inInset }))),
  ]
    .filter(({ inInset }) => !inInset)
    .map(({ latitude, longitude }): MapView => {
      const turned = turnToward({ longitude, view });
      return { east: turned, north: latitude, south: latitude, west: turned };
    });

  const width = view.east - view.west;
  const height = view.north - view.south;

  const cut = (await readPlaces(codes))
    .map((area) => readMainland(area))
    .filter(({ east, north, south, west }) => {
      const longitude = turnToward({ longitude: (east + west) / 2, view });
      const latitude = (north + south) / 2;

      return (
        east - west < width &&
        north - south < height &&
        longitude === (east + west) / 2 &&
        longitude > view.west &&
        longitude < view.east &&
        latitude > view.south &&
        latitude < view.north
      );
    });

  const margin = Math.min(width, height) * EDGE_SHARE;
  return join([view, ...[...spots, ...cut].map((held) => grow({ by: margin, view: held }))]);
}

function codesOf({ place }: LessonMap["labels"][number]): string[] {
  return "codes" in place ? place.codes : [];
}

/**
 * A map that names a state draws its country as states, so the country's own name and color go to
 * all of them but the ones the map names apart.
 */
export async function spellOutCountries(map: LessonMap): Promise<LessonMap> {
  const listed = new Set([
    ...map.areas.flatMap(({ codes }) => codes),
    ...map.labels.flatMap((label) => codesOf(label)),
  ]);

  const states = [...listed].filter((code) => isRegionCode(code));
  const countries = new Set(states.map((code) => code.slice(0, 2)));

  if (![...listed].some((code) => countries.has(code))) {
    return map;
  }

  const regions = await loadRegions();

  const spellOut = (codes: readonly string[]) =>
    codes.flatMap((code) =>
      countries.has(code)
        ? regions
            .map((region) => region.code)
            .filter((region) => region.startsWith(`${code}-`) && !listed.has(region))
        : [code],
    );

  return {
    ...map,
    areas: map.areas.map((area) => ({ ...area, codes: spellOut(area.codes) })),
    labels: map.labels.map((label) =>
      "codes" in label.place
        ? { ...label, place: { ...label.place, codes: spellOut(label.place.codes) } }
        : label,
    ),
  };
}

/** The edges of the enlarged part: close around the places it enlarges, or as asked without one. */
export async function readInsetView({
  codes,
  view,
}: NonNullable<LessonMap["inset"]>): Promise<MapView> {
  const places = (await readPlaces(codes)).map((area) => readMainland(area));

  if (places.length === 0) {
    return view;
  }

  const held = join(places);
  const side = Math.max(held.east - held.west, held.north - held.south);
  return grow({ by: side * INSET_MARGIN, view: held });
}
