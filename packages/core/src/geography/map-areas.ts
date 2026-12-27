import "server-only";
import { geoArea, geoBounds } from "d3-geo";
import {
  type GeoJsonProperties,
  type Geometry,
  type MultiLineString,
  type MultiPolygon,
  type Polygon,
  type Position,
} from "geojson";
import { feature, neighbors } from "topojson-client";
import {
  type GeometryCollection,
  type GeometryObject,
  type Objects,
  type Topology,
} from "topojson-specification";
import { COUNTRY_CODES } from "./country-codes";
import { withUkraineWhole } from "./ukraine-borders";

/** `color` is the same for a place in every map, and never its neighbor's. */
export type MapArea = {
  bounds: [[number, number], [number, number]];
  code: string;
  color: number;
  /** Its outline, without the cuts the data makes where the world wraps around. */
  borders: MultiLineString;
  geometry: MultiPolygon;
};

type AreaCode = (properties: GeoJsonProperties, id: string) => string | null;

/** How many colors keep every two neighbors apart. */
export const AREA_COLORS = 6;

/** Pieces the data draws apart from the country the app's other maps show them in. */
const PART_OF: Readonly<Record<string, string>> = {
  Baikonur: "KZ",
  "Cyprus U.N. Buffer Zone": "CY",
  "DISPUTED-NC": "CY",
  "DISPUTED-SL": "SO",
};

/** Natural Earth (public domain), through world-atlas, sane-topojson and `maps:regions`. */
const SOURCES = {
  detailed: () => import("world-atlas/countries-10m.json"),
  overview: () => import("world-atlas/countries-50m.json"),
  regions: () => import("./generated/regions.json"),
  waters: () => import("sane-topojson/dist/world_50m.json"),
};

function isTopology(value: unknown): value is Topology<Objects> {
  return (
    typeof value === "object" && value !== null && "type" in value && value.type === "Topology"
  );
}

async function readTopology(source: keyof typeof SOURCES): Promise<Topology<Objects>> {
  const value: unknown = (await SOURCES[source]()).default;

  if (!isTopology(value)) {
    throw new TypeError(`${source} isn't a TopoJSON topology`);
  }

  return withUkraineWhole(value);
}

function isCollection(object: GeometryObject | undefined): object is GeometryCollection {
  return object?.type === "GeometryCollection";
}

function readCollection(topology: Topology<Objects>, name: string): GeometryCollection {
  const object = topology.objects[name];

  if (!isCollection(object)) {
    throw new TypeError(`The map data has no "${name}"`);
  }

  return object;
}

function isArea(geometry: Geometry | null): geometry is MultiPolygon | Polygon {
  return geometry?.type === "MultiPolygon" || geometry?.type === "Polygon";
}

const HALF_SPHERE = 2 * Math.PI;

/** A few tiny pieces run the wrong way round in the data, which would fill the globe but for them. */
function turnRight(rings: Position[][]): Position[][] {
  return geoArea({ coordinates: rings, type: "Polygon" }) > HALF_SPHERE
    ? rings.map((ring) => ring.toReversed())
    : rings;
}

function readPieces(geometry: MultiPolygon | Polygon): MultiPolygon {
  const pieces = geometry.type === "Polygon" ? [geometry.coordinates] : geometry.coordinates;
  return { coordinates: pieces.map((rings) => turnRight(rings)), type: "MultiPolygon" };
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

/** The busiest places choose first, each starting from a color of its own so far places differ too. */
function colorApart(collection: GeometryCollection): number[] {
  const near = neighbors(collection.geometries);
  const colors: number[] = [];

  const order = near
    .map((others, index) => ({ index, others }))
    .toSorted((a, b) => b.others.length - a.others.length || a.index - b.index);

  order.forEach(({ index, others }) => {
    const taken = new Set(others.map((other) => colors[other]));
    const choices = Array.from({ length: AREA_COLORS }, (_, step) => (index + step) % AREA_COLORS);
    colors[index] = choices.find((color) => !taken.has(color)) ?? index % AREA_COLORS;
  });

  return colors;
}

function readAreas({
  codeOf,
  object,
  topology,
}: {
  codeOf: AreaCode;
  object: string;
  topology: Topology<Objects>;
}): MapArea[] {
  const collection = readCollection(topology, object);
  const colors = colorApart(collection);

  return feature(topology, collection).features.flatMap(({ geometry, id, properties }, index) => {
    const code = codeOf(properties, String(id ?? ""));

    if (code === null || !isArea(geometry)) {
      return [];
    }

    const pieces = readPieces(geometry);

    return [
      {
        borders: readBorders(pieces),
        bounds: geoBounds(pieces),
        code,
        color: colors[index] ?? 0,
        geometry: pieces,
      },
    ];
  });
}

const countryCode: AreaCode = (properties) => {
  const name = String(properties?.name);
  const code = COUNTRY_CODES[name] ?? name;
  return PART_OF[code] ?? code;
};

const regionCode: AreaCode = (_, id) => id;

/** One read per server: the data never changes. */
const loaded = new Map<string, Promise<unknown>>();

function once<Value>(key: string, load: () => Promise<Value>): Promise<Value> {
  const known = loaded.get(key);

  if (known) {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Each key has one loader.
    return known as Promise<Value>;
  }

  const value = load();
  loaded.set(key, value);
  // oxlint-disable-next-line zoonk/no-silent-catch -- Only clears the cache; the caller awaits the same promise and decides its failure.
  value.catch(() => loaded.delete(key));
  return value;
}

function loadDetailedCountries(): Promise<MapArea[]> {
  return once("detailed", async () =>
    readAreas({
      codeOf: countryCode,
      object: "countries",
      topology: await readTopology("detailed"),
    }),
  );
}

/** A wide map has simpler outlines, the colors of a close one, and the places too small for them. */
export function loadCountries({ isWide }: { isWide: boolean }): Promise<MapArea[]> {
  if (!isWide) {
    return loadDetailedCountries();
  }

  return once("overview", async () => {
    const [topology, detailed] = await Promise.all([
      readTopology("overview"),
      loadDetailedCountries(),
    ]);

    const colors = new Map(detailed.map(({ code, color }) => [code, color]));

    const areas = readAreas({ codeOf: countryCode, object: "countries", topology });
    const drawn = new Set(areas.map(({ code }) => code));

    return [
      ...areas.map((area) => ({ ...area, color: colors.get(area.code) ?? area.color })),
      ...detailed.filter(({ code }) => !drawn.has(code)),
    ];
  });
}

/** Every country's states and provinces. */
export function loadRegions(): Promise<MapArea[]> {
  return once("regions", async () =>
    readAreas({ codeOf: regionCode, object: "regions", topology: await readTopology("regions") }),
  );
}

export function loadWaters(): Promise<{ lakes: Geometry[]; rivers: Geometry[] }> {
  return once("waters", async () => {
    const topology = await readTopology("waters");

    const read = (object: string) =>
      feature(topology, readCollection(topology, object)).features.map(({ geometry }) => geometry);

    return { lakes: read("lakes"), rivers: read("rivers") };
  });
}
