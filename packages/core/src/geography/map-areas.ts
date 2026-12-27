import "server-only";
import { type MultiLineString, type MultiPolygon, type Position } from "geojson";

/** In degrees. `east` counts on past 180 across that meridian. */
export type Edges = { east: number; north: number; south: number; west: number };

/** An outline as `maps:data` packs it: text, a tenth of the memory of its coordinates. */
export type PackedShape = { edges: Edges; lines: string };

/** `color` is the same for a place in every map, and never its neighbor's. */
export type PackedArea = PackedShape & {
  code: string;
  color: number;
  /** The edges of its largest piece, without its far islands or territories. */
  mainland: Edges;
};

export type MapArea = Pick<PackedArea, "code" | "color"> & {
  /** Its outline, without the cuts the data makes where the world wraps around. */
  borders: MultiLineString;
  geometry: MultiPolygon;
};

/** The steps in a degree, as `maps:data` packs it. */
const STEPS = 10_000;

function unpackLine(steps: readonly number[]): Position[] {
  let longitude = 0;
  let latitude = 0;

  return Array.from({ length: steps.length / 2 }, (_, index) => {
    longitude += steps[index * 2] ?? 0;
    latitude += steps[index * 2 + 1] ?? 0;
    return [longitude / STEPS, latitude / STEPS];
  });
}

function unpackLines({ lines }: PackedShape): Position[][][] {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- `maps:data` packs every outline this way.
  const pieces = JSON.parse(lines) as number[][][];
  return pieces.map((piece) => piece.map((line) => unpackLine(line)));
}

const LAST_MERIDIAN = 179.99;
const LAST_PARALLEL = 89.9;

function isOnCut(position: Position): boolean {
  const [longitude = 0, latitude = 0] = position;
  return Math.abs(longitude) >= LAST_MERIDIAN || Math.abs(latitude) >= LAST_PARALLEL;
}

/** Joins what's on each side of a cut, which would otherwise read as a border. */
function readBorders({ coordinates }: MultiPolygon): MultiLineString {
  const lines = coordinates.flat().flatMap((ring) => {
    const pieces: Position[][] = [[]];

    ring.forEach((position, index) => {
      const before = ring[index - 1];

      if (before && isOnCut(before) && isOnCut(position)) {
        pieces.push([]);
      }

      pieces.at(-1)?.push(position);
    });

    return pieces.filter((piece) => piece.length > 1);
  });

  return { coordinates: lines, type: "MultiLineString" };
}

export function unpackArea(area: PackedArea): MapArea {
  const geometry: MultiPolygon = { coordinates: unpackLines(area), type: "MultiPolygon" };
  return { borders: readBorders(geometry), code: area.code, color: area.color, geometry };
}

export function unpackLake(lake: PackedShape): MultiPolygon {
  return { coordinates: unpackLines(lake), type: "MultiPolygon" };
}

export function unpackRiver(river: PackedShape): MultiLineString {
  return { coordinates: unpackLines(river).flat(), type: "MultiLineString" };
}

/** A wide map has simpler outlines, the colors of a close one, and the places too small for them. */
export async function loadCountries({ isWide }: { isWide: boolean }): Promise<PackedArea[]> {
  const { default: countries } = isWide
    ? await import("./generated/wide-countries.json")
    : await import("./generated/countries.json");

  return countries;
}

/** Every country's states and provinces. */
export async function loadRegions(): Promise<PackedArea[]> {
  return (await import("./generated/states.json")).default;
}

export async function loadLakes(): Promise<PackedShape[]> {
  return (await import("./generated/lakes.json")).default;
}

export async function loadRivers(): Promise<PackedShape[]> {
  return (await import("./generated/rivers.json")).default;
}
