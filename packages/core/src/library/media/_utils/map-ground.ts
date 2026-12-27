import "server-only";
import { type LessonMap, type MapColor } from "@zoonk/ai/tasks/images/lesson-map-schema";
import { geoContains } from "d3-geo";
import { type Geometry } from "geojson";
import {
  type MapArea,
  type PackedShape,
  loadCountries,
  loadLakes,
  loadRegions,
  loadRivers,
  unpackArea,
  unpackLake,
  unpackRiver,
} from "../../../geography/map-areas";
import seaPassages from "../../../geography/sea-passages.json" with { type: "json" };
import { DiagramFlawError } from "./diagram-shapes";
import { type MapFrame } from "./map-frame";
import { BORDER } from "./map-furniture";
import { type MapRooms, roomKey } from "./map-labels";
import { type MapRoom, measureRoom } from "./map-room";

type Size = { height: number; width: number };

/** What places under one name or color share: a chosen color, or null for their own. */
type Fill = { codes: readonly string[]; color: MapColor | null };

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

const OWN_COLORS: readonly MapColor[] = ["orange", "green", "purple", "yellow", "teal", "blue"];

/** Past this many degrees across, simpler outlines look the same and heavy ones hide the islands. */
const WIDE_VIEW = 40;

function isWide({ view }: MapFrame): boolean {
  return view.east - view.west > WIDE_VIEW;
}

export function isRegionCode(code: string): boolean {
  return /^[A-Z]{2}-/u.test(code);
}

/** Every place colored or named, one entry for each name or color: a named one is always colored. */
export function readFills({ areas, labels }: LessonMap): Fill[] {
  const named = labels.flatMap(({ place }) =>
    place.kind === "area" ? [{ codes: place.codes, color: null }] : [],
  );

  return [...areas, ...named];
}

/**
 * A place keeps its own color, which no neighbor has. A group takes its first member's or the next
 * one free, since the group beside it may have started from the same, and so does a state beside
 * another country, and a place whose own color was chosen for others. A chosen color comes first and a smaller group before a larger one, so a place
 * singled out within a group stays so.
 */
function pickColors({
  areas,
  fills,
}: {
  areas: readonly MapArea[];
  fills: readonly Fill[];
}): Map<string, string> {
  const own = new Map(areas.map(({ code, color }) => [code, color % OWN_COLORS.length]));
  const taken = new Set<number>();
  const colors = new Map<string, string>();
  const chosen = new Set(fills.flatMap(({ color }) => color ?? []));
  const levels = new Set(fills.flatMap(({ codes }) => codes.map((code) => isRegionCode(code))));

  fills
    .toSorted(
      (a, b) =>
        Number(a.color === null) - Number(b.color === null) || a.codes.length - b.codes.length,
    )
    .forEach(({ codes, color }) => {
      if (codes.every((code) => colors.has(code))) {
        return;
      }

      const first = own.get(codes[0] ?? "") ?? 0;
      const choices = OWN_COLORS.map((_, step) => (first + step) % OWN_COLORS.length);
      const isChosen = chosen.has(OWN_COLORS[first] ?? "orange");
      const mayClash = codes.length > 1 || levels.size > 1 || isChosen;
      const free = mayClash ? choices.find((choice) => !taken.has(choice)) : first;
      const picked = free ?? first;

      taken.add(color === null ? picked : OWN_COLORS.indexOf(color));

      codes
        .filter((code) => !colors.has(code))
        .forEach((code) => {
          colors.set(code, FILLS[color ?? OWN_COLORS[picked] ?? "orange"]);
        });
    });

  return colors;
}

/** A place only colored may be part of another in the data, as French Guiana is, so it's left out. */
export async function readGeography({
  codes,
  frame,
  named,
  rivers,
}: {
  codes: readonly string[];
  frame: MapFrame;
  named: readonly string[];
  rivers: boolean;
}): Promise<Geography> {
  const countriesWithRegions = new Set(
    codes.filter((code) => isRegionCode(code)).map((code) => code.slice(0, 2)),
  );

  const [countries, regions, lakes, streams] = await Promise.all([
    loadCountries({ isWide: isWide(frame) }),
    countriesWithRegions.size > 0 ? loadRegions() : [],
    loadLakes(),
    rivers ? loadRivers() : [],
  ]);

  const known = new Set([...countries, ...regions].map((area) => area.code));
  const unknown = named.filter((code) => !known.has(code));

  if (unknown.length > 0) {
    throw new DiagramFlawError(
      `the map has no place with the code ${unknown.join(", ")}: use today's ISO codes, a state's with its country's ("BR-BA"), and for a place that no longer exists, those of every country or state it was made of`,
    );
  }

  const isNear = ({ edges }: PackedShape) => frame.reaches(edges);

  return {
    countries: countries
      .filter((area) => !countriesWithRegions.has(area.code) && isNear(area))
      .map((area) => unpackArea(area)),
    lakes: lakes.filter((lake) => isNear(lake)).map((lake) => unpackLake(lake)),
    regions: regions
      .filter((area) => countriesWithRegions.has(area.code.slice(0, 2)) && isNear(area))
      .map((area) => unpackArea(area)),
    rivers: streams.filter((river) => isNear(river)).map((river) => unpackRiver(river)),
  };
}

export function drawGround({
  everyCountry,
  fills,
  frame,
  geography: { countries, lakes, regions, rivers },
}: {
  everyCountry: boolean;
  fills: readonly Fill[];
  frame: MapFrame;
  geography: Geography;
}): string {
  const { box, draw } = frame;
  const width = isWide(frame) ? BORDER.width / 2 : BORDER.width;
  const border = `stroke="${BORDER.color}" stroke-width="${String(width)}" stroke-linejoin="round"`;

  const areas = [...countries, ...regions];
  const colors = pickColors({ areas, fills });

  const fill = (area: MapArea) => {
    const own = FILLS[OWN_COLORS[area.color % OWN_COLORS.length] ?? "orange"];
    const color = colors.get(area.code) ?? (everyCountry ? own : LAND);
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

/** Stands for the room only a sea route, a river or a sea's name asks for, on a map without one. */
const UNASKED: MapRoom = () => 0;

export async function measureRooms({
  canvas,
  everyCountry,
  fills,
  frame,
  geography: { countries, lakes, regions, rivers },
  hasSeaRoute,
  hasSurface,
  named,
}: {
  canvas: Size;
  everyCountry: boolean;
  fills: readonly Fill[];
  frame: MapFrame;
  geography: Geography;
  hasSeaRoute: boolean;
  hasSurface: boolean;
  named: readonly (readonly string[])[];
}): Promise<MapRooms> {
  const paint = (areas: readonly MapArea[], fill: string) =>
    areas.map(({ geometry }) => `<path d="${frame.draw(geometry)}" fill="${fill}"/>`).join("");

  const paintRivers = (color: string) =>
    rivers
      .map(
        (river) =>
          `<path d="${frame.draw(river)}" fill="none" stroke="${color}" stroke-width="12"/>`,
      )
      .join("");

  const paintLakes = (fill: string) =>
    lakes.map((lake) => `<path d="${frame.draw(lake)}" fill="${fill}"/>`).join("");

  const barriers = `${paintLakes("#000000")}${paintRivers("#000000")}`;

  const all = [...countries, ...regions];
  const filled = new Set(fills.flatMap(({ codes }) => codes));
  const colored = all.filter(({ code }) => everyCountry || filled.has(code));

  // The canals, and the straits a wide map draws shut.
  const passages = Object.values(seaPassages)
    .map(
      (coordinates) =>
        `<path d="${frame.draw({ coordinates, type: "LineString" })}" fill="none" stroke="#000000" stroke-width="12"/>`,
    )
    .join("");

  const [ashore, covered, land, streams, sea, ...rooms] = await Promise.all([
    hasSeaRoute
      ? measureRoom({ canvas, shapes: `${paint(all, "#ffffff")}${barriers}${passages}` })
      : UNASKED,
    measureRoom({ canvas, shapes: paint(colored, "#ffffff") }),
    hasSurface ? measureRoom({ canvas, shapes: `${paint(all, "#ffffff")}${barriers}` }) : UNASKED,
    rivers.length > 0 ? measureRoom({ canvas, shapes: paintRivers("#ffffff") }) : UNASKED,
    hasSurface
      ? measureRoom({
          canvas,
          shapes: `<rect width="100%" height="100%" fill="#ffffff"/>${paint(all, "#000000")}${paintLakes("#ffffff")}${paintRivers("#000000")}`,
        })
      : UNASKED,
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

  return {
    areas: new Map(areas),
    ashore,
    canvas,
    covered,
    isLand: ({ latitude, longitude }) =>
      all.some(({ geometry }) => geoContains(geometry, [longitude, latitude])) &&
      !lakes.some((lake) => geoContains(lake, [longitude, latitude])),
    land,
    rivers: streams,
    sea,
  };
}
