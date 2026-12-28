import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { type GeoPermissibleObjects, geoArea, geoBounds } from "d3-geo";
import { type GeoJsonProperties, type Geometry, type Polygon, type Position } from "geojson";
import waters50m from "sane-topojson/dist/world_50m.json" with { type: "json" };
import { feature, neighbors } from "topojson-client";
import {
  type GeometryCollection,
  type GeometryObject,
  type Objects,
  type Topology,
} from "topojson-specification";
import countries10m from "world-atlas/countries-10m.json" with { type: "json" };
import countries50m from "world-atlas/countries-50m.json" with { type: "json" };
import { COUNTRY_CODES } from "../base-maps/country-codes";
import { withUkraineWhole } from "../base-maps/ukraine-borders";
import { downloadStates } from "./download-states";

/**
 * Prepares what lesson maps are drawn from, once, so a server only reads the places a map shows:
 * Natural Earth (public domain), through world-atlas and sane-topojson.
 */
type Edges = { east: number; north: number; south: number; west: number };
type PackedShape = { edges: Edges; lines: string };
type PackedArea = PackedShape & { code: string; color: number; mainland: Edges };

const OUTPUT = join(import.meta.dirname, "../../src/geography/generated");

/** How many colors keep every two neighbors apart. */
const AREA_COLORS = 6;

/** Coordinates are kept as steps of a ten-thousandth of a degree, about 11 meters. */
const STEPS = 10_000;

/** Pieces the data draws apart from the country the app's other maps show them in. */
const PART_OF: Readonly<Record<string, string>> = {
  Baikonur: "KZ",
  "Cyprus U.N. Buffer Zone": "CY",
  "DISPUTED-NC": "CY",
  "DISPUTED-SL": "SO",
};

function isTopology(value: unknown): value is Topology<Objects> {
  return (
    typeof value === "object" && value !== null && "type" in value && value.type === "Topology"
  );
}

function isCollection(object: GeometryObject | undefined): object is GeometryCollection {
  return object?.type === "GeometryCollection";
}

function readSource({ name, source }: { name: string; source: unknown }) {
  if (!isTopology(source)) {
    throw new TypeError(`The source of "${name}" isn't a TopoJSON topology`);
  }

  const topology = withUkraineWhole(source);
  const collection = topology.objects[name];

  if (!isCollection(collection)) {
    throw new TypeError(`The map data has no "${name}"`);
  }

  return { collection, features: feature(topology, collection).features };
}

const HALF_SPHERE = 2 * Math.PI;

/** A few tiny pieces run the wrong way round in the data, which would fill the globe but for them. */
function turnRight(rings: Position[][]): Position[][] {
  return geoArea({ coordinates: rings, type: "Polygon" }) > HALF_SPHERE
    ? rings.map((ring) => ring.toReversed())
    : rings;
}

function readPieces(geometry: Geometry | null): Position[][][] | null {
  if (geometry?.type === "Polygon") {
    return [turnRight(geometry.coordinates)];
  }

  return geometry?.type === "MultiPolygon"
    ? geometry.coordinates.map((rings) => turnRight(rings))
    : null;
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

/** Each point is how far it is from the one before, which keeps the text short. */
function packLine(line: Position[]): number[] {
  const steps = line.map((position) => position.map((degrees) => Math.round(degrees * STEPS)));

  return steps.flatMap(([longitude = 0, latitude = 0], index) => {
    const [fromLongitude = 0, fromLatitude = 0] = steps[index - 1] ?? [];
    return [longitude - fromLongitude, latitude - fromLatitude];
  });
}

function packLines(pieces: Position[][][]): string {
  return JSON.stringify(pieces.map((lines) => lines.map((line) => packLine(line))));
}

const FULL_TURN = 360;

/** The edges of a shape: one that crosses the 180° meridian counts on past it. */
function readEdges(shape: GeoPermissibleObjects): Edges {
  const [[west, south], [east, north]] = geoBounds(shape);
  return { east: east < west ? east + FULL_TURN : east, north, south, west };
}

/** The edges of a place's largest piece: the mainland, never its far islands or territories. */
function readMainland(pieces: Position[][][]): Edges {
  const [mainland] = pieces
    .map((coordinates): Polygon => ({ coordinates, type: "Polygon" }))
    .toSorted((a, b) => geoArea(b) - geoArea(a));

  if (!mainland) {
    throw new Error("A place has no outline");
  }

  return readEdges(mainland);
}

function packAreas({
  codeOf,
  name,
  source,
}: {
  codeOf: (area: { id: string; properties: GeoJsonProperties }) => string;
  name: string;
  source: unknown;
}): PackedArea[] {
  const { collection, features } = readSource({ name, source });
  const colors = colorApart(collection);

  return features.flatMap(({ geometry, id, properties }, index) => {
    const pieces = readPieces(geometry);

    if (!pieces) {
      return [];
    }

    return [
      {
        code: codeOf({ id: String(id ?? ""), properties }),
        color: colors[index] ?? 0,
        edges: readEdges({ coordinates: pieces, type: "MultiPolygon" }),
        lines: packLines(pieces),
        mainland: readMainland(pieces),
      },
    ];
  });
}

function packCountries(source: unknown): PackedArea[] {
  return packAreas({
    codeOf: ({ properties }) => {
      const name = String(properties?.name);
      const code = COUNTRY_CODES[name] ?? name;
      return PART_OF[code] ?? code;
    },
    name: "countries",
    source,
  });
}

function packWaters(name: "lakes" | "rivers"): PackedShape[] {
  return readSource({ name, source: waters50m }).features.map(({ geometry }) => {
    const edges = readEdges(geometry);

    if (geometry.type === "LineString") {
      return { edges, lines: packLines([[geometry.coordinates]]) };
    }

    if (geometry.type === "MultiLineString" || geometry.type === "Polygon") {
      return { edges, lines: packLines([geometry.coordinates]) };
    }

    throw new TypeError(`One of the ${name} is a ${geometry.type}`);
  });
}

function write({ data, name }: { data: PackedShape[]; name: string }) {
  writeFileSync(join(OUTPUT, `${name}.json`), `${JSON.stringify(data)}\n`);
}

const countries = packCountries(countries10m);
const colors = new Map(countries.map(({ code, color }) => [code, color]));
const wideCountries = packCountries(countries50m);
const drawn = new Set(wideCountries.map(({ code }) => code));

write({ data: countries, name: "countries" });

// A wide map keeps the colors of a close one, and the places too small for its simpler outlines.
write({
  data: [
    ...wideCountries.map((area) => ({ ...area, color: colors.get(area.code) ?? area.color })),
    ...countries.filter(({ code }) => !drawn.has(code)),
  ],
  name: "wide-countries",
});

write({
  data: packAreas({ codeOf: ({ id }) => id, name: "regions", source: await downloadStates() }),
  name: "states",
});

write({ data: packWaters("lakes"), name: "lakes" });
write({ data: packWaters("rivers"), name: "rivers" });
