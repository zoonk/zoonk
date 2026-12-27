import "server-only";
import { type LessonMap, type MapColor } from "@zoonk/ai/tasks/images/lesson-map";
import { type Geometry } from "geojson";
import {
  AREA_COLORS,
  type MapArea,
  loadCountries,
  loadRegions,
  loadWaters,
} from "../../../geography/map-areas";
import { DiagramFlawError } from "./diagram-shapes";
import { type MapFrame, type MapView, isNearView } from "./map-frame";
import { BORDER } from "./map-furniture";
import { type MapRooms, roomKey } from "./map-labels";
import { measureRoom } from "./map-room";

type Size = { height: number; width: number };

/** What a place is colored: a chosen color, or its own. Places under one name share the first one's. */
type Fill = { chosen: MapColor | null; from: string };

type Geography = {
  countries: MapArea[];
  lakes: Geometry[];
  regions: MapArea[];
  rivers: Geometry[];
};

const SEA = "#dcebf6";
export const LAND = "#f3f0e8";
const RIVER = { color: "#5b9fd0", width: 6 } as const;

export const FILLS: Record<MapColor, string> = {
  blue: "#b3c3f5",
  green: "#b9dca2",
  highlight: "#fbc843",
  orange: "#f8bd8d",
  purple: "#d3c0f3",
  teal: "#98d6ca",
  yellow: "#eeee98",
};

/** The colors places take on their own: the highlight is only ever chosen. */
const OWN_COLORS: readonly MapColor[] = ["orange", "green", "purple", "yellow", "teal", "blue"];

/** Past this many degrees across, simpler outlines look the same and heavy ones hide the islands. */
const WIDE_VIEW = 40;

function isWide({ view }: MapFrame): boolean {
  return view.east - view.west > WIDE_VIEW;
}

function isRegionCode(code: string): boolean {
  return /^[A-Z]{2}-/u.test(code);
}

/** Every place colored or named, with its color: a named one is always colored. */
export function readFills(map: LessonMap): Map<string, Fill> {
  const named = map.labels.flatMap(({ place }) =>
    place.kind === "area" ? [{ codes: place.codes, color: null }] : [],
  );

  return new Map(
    [...named, ...map.areas].flatMap(({ codes, color }) =>
      codes.map((code): [string, Fill] => [code, { chosen: color, from: codes[0] ?? code }]),
    ),
  );
}

/** The room an enlarged place keeps around it, as a share of its longer side. */
const INSET_MARGIN = 0.4;

const FULL_TURN = 360;

/** The edges of the enlarged part: close around the places it enlarges, or as asked without one. */
export async function readInsetView({
  codes,
  view,
}: NonNullable<LessonMap["inset"]>): Promise<MapView> {
  const [countries, regions] = await Promise.all([
    loadCountries({ isWide: false }),
    codes.some((code) => isRegionCode(code)) ? loadRegions() : [],
  ]);

  const areas = [...countries, ...regions].filter(({ code }) => codes.includes(code));

  if (areas.length === 0) {
    return view;
  }

  const west = Math.min(...areas.map(({ bounds }) => bounds[0][0]));
  const south = Math.min(...areas.map(({ bounds }) => bounds[0][1]));
  const north = Math.max(...areas.map(({ bounds }) => bounds[1][1]));

  const east = Math.max(
    ...areas.map(({ bounds: [[start], [end]] }) => (end < start ? end + FULL_TURN : end)),
  );

  const margin = Math.max(east - west, north - south) * INSET_MARGIN;

  return { east: east + margin, north: north + margin, south: south - margin, west: west - margin };
}

export async function readGeography({
  codes,
  frame,
  rivers,
}: {
  codes: readonly string[];
  frame: MapFrame;
  rivers: boolean;
}): Promise<Geography> {
  const { view } = frame;

  const countriesWithRegions = new Set(
    codes.filter((code) => isRegionCode(code)).map((code) => code.slice(0, 2)),
  );

  const [countries, regions, waters] = await Promise.all([
    loadCountries({ isWide: isWide(frame) }),
    countriesWithRegions.size > 0 ? loadRegions() : [],
    loadWaters(),
  ]);

  const known = new Set([...countries, ...regions].map((area) => area.code));
  const unknown = codes.filter((code) => !known.has(code));

  if (unknown.length > 0) {
    throw new DiagramFlawError(
      `the map has no place with the code ${unknown.join(", ")}: use today's ISO codes, a state's with its country's ("BR-BA"), and for a place that no longer exists, those of every country or state it was made of`,
    );
  }

  return {
    countries: countries.filter(
      (area) => !countriesWithRegions.has(area.code) && isNearView({ area, view }),
    ),
    lakes: waters.lakes,
    regions: regions.filter(
      (area) => countriesWithRegions.has(area.code.slice(0, 2)) && isNearView({ area, view }),
    ),
    rivers: rivers ? waters.rivers : [],
  };
}

function fillOf({
  area,
  everyCountry,
  fills,
  ownColors,
}: {
  area: MapArea;
  everyCountry: boolean;
  fills: ReadonlyMap<string, Fill>;
  ownColors: ReadonlyMap<string, number>;
}): string {
  const fill = fills.get(area.code);

  if (fill?.chosen) {
    return FILLS[fill.chosen];
  }

  if (!fill && !everyCountry) {
    return LAND;
  }

  const own = ownColors.get(fill?.from ?? area.code) ?? area.color;
  return FILLS[OWN_COLORS[own % AREA_COLORS] ?? "orange"];
}

/** The seas, the land, its borders and its waters. */
export function drawGround({
  everyCountry,
  fills,
  frame,
  geography: { countries, lakes, regions, rivers },
}: {
  everyCountry: boolean;
  fills: ReadonlyMap<string, Fill>;
  frame: MapFrame;
  geography: Geography;
}): string {
  const { box, draw } = frame;
  const width = isWide(frame) ? BORDER.width / 2 : BORDER.width;
  const border = `stroke="${BORDER.color}" stroke-width="${String(width)}" stroke-linejoin="round"`;

  const areas = [...countries, ...regions];
  const ownColors = new Map(areas.map(({ code, color }) => [code, color]));

  const fill = (area: MapArea) => {
    const color = fillOf({ area, everyCountry, fills, ownColors });
    return `<path d="${draw(area.geometry)}" fill="${color}" stroke="${color}" stroke-width="1"/>`;
  };

  return [
    `<rect x="${String(box.x)}" y="${String(box.y)}" width="${String(box.width)}" height="${String(box.height)}" fill="${SEA}"/>`,
    ...areas.map((area) => fill(area)),
    ...areas.map((area) => `<path d="${draw(area.borders)}" fill="none" ${border}/>`),
    ...lakes.map(
      (lake) =>
        `<path d="${draw(lake)}" fill="${SEA}" stroke="${BORDER.color}" stroke-width="1.5"/>`,
    ),
    ...rivers.map(
      (river) =>
        `<path d="${draw(river)}" fill="none" stroke="${RIVER.color}" stroke-width="${String(RIVER.width)}" stroke-linecap="round" stroke-linejoin="round"/>`,
    ),
  ].join("");
}

/** The rooms names may go in, each measured with the waters and other places taken out. */
export async function measureRooms({
  canvas,
  everyCountry,
  fills,
  frame,
  geography: { countries, lakes, regions, rivers },
  named,
}: {
  canvas: Size;
  everyCountry: boolean;
  fills: ReadonlyMap<string, Fill>;
  frame: MapFrame;
  geography: Geography;
  named: readonly (readonly string[])[];
}): Promise<MapRooms> {
  const paint = (areas: readonly MapArea[], fill: string) =>
    areas.map(({ geometry }) => `<path d="${frame.draw(geometry)}" fill="${fill}"/>`).join("");

  const barriers = [
    ...lakes.map((lake) => `<path d="${frame.draw(lake)}" fill="#000000"/>`),
    ...rivers.map(
      (river) => `<path d="${frame.draw(river)}" fill="none" stroke="#000000" stroke-width="12"/>`,
    ),
  ].join("");

  const all = [...countries, ...regions];
  const colored = all.filter(({ code }) => everyCountry || fills.has(code));

  const [covered, land, sea, ...rooms] = await Promise.all([
    measureRoom({ canvas, shapes: paint(colored, "#ffffff") }),
    measureRoom({ canvas, shapes: `${paint(countries, "#ffffff")}${barriers}` }),
    measureRoom({
      canvas,
      shapes: `<rect width="100%" height="100%" fill="#ffffff"/>${paint(countries, "#000000")}${barriers}`,
    }),
    ...named.map((codes) =>
      measureRoom({
        canvas,
        shapes: `${paint(
          all.filter((area) => codes.includes(area.code)),
          "#ffffff",
        )}${barriers}`,
      }),
    ),
  ]);

  const areas = named.flatMap((codes, index) => {
    const room = rooms[index];
    const middle = frame.middleOf(all.filter((area) => codes.includes(area.code)));
    return room ? [[roomKey(codes), { middle, room }] as const] : [];
  });

  return { areas: new Map(areas), covered, land, sea };
}
