import "server-only";
import { sumOf } from "@zoonk/utils/number";
import { type Position } from "geojson";
import {
  type MapArea,
  type PackedArea,
  loadCountries,
  loadRegions,
  unpackArea,
} from "../../../geography/map-areas";
import { DRAWING_LIMITS } from "./drawing-kit";

type Point = readonly [x: number, y: number];
type Ring = readonly Point[];

/** The part of the world a drawing shows, and the box it's in, as its program's `map` wrote them. */
type LandView = {
  east: number;
  height: number;
  north: number;
  south: number;
  west: number;
  width: number;
  x: number;
  y: number;
};

const LAND = /data-land="(?<view>[^"|]*)\|(?<codes>[^"]*)"/gu;

/** From here on, the simpler outlines made for a map of the world are enough. */
const WIDE_SPAN = 70;
/** Nobody sees a turn smaller than this on a phone, in the drawing's own pixels. */
const LEAST_TURN = 0.4;
const LEAST_ISLAND = 3;
/** Letters of packed outline read for one drawing: every country in the world, once. */
const MOST_WORK = 5_000_000;
const HALF_TURN = 180;
const FULL_TURN = 360;
const POLE = 90;
/** Far more than a drawing has, and the most its outlines are worked out for. */
const MOST_PIXELS = 1000;

function readView(text: string): LandView | null {
  const numbers = text.split(",").map(Number);
  const [west = 0, south = 0, east = 0, north = 0, x = 0, y = 0, width = 0, height = 0] = numbers;

  const isOnEarth =
    east > west && east - west <= FULL_TURN && north > south && north <= POLE && south >= -POLE;

  const isInDrawing = [x, y, width, height].every((one) => Math.abs(one) <= MOST_PIXELS);

  return numbers.every((one) => Number.isFinite(one)) && isOnEarth && isInDrawing
    ? { east, height, north, south, west, width, x, y }
    : null;
}

/**
 * The kit's own `map` places a city with the same sum.
 * copied-on-purpose: the kit runs inside QuickJS, which imports nothing.
 */
function createProjection({ east, height, north, south, west, width, x, y }: LandView) {
  const narrowing = Math.cos((((north + south) / 2) * Math.PI) / HALF_TURN);
  const scale = Math.min(width / ((east - west) * narrowing), height / (north - south));
  const left = x + (width - (east - west) * narrowing * scale) / 2;
  const top = y + (height - (north - south) * scale) / 2;

  return {
    box: {
      bottom: top + (north - south) * scale,
      left,
      right: left + (east - west) * narrowing * scale,
      top,
    },
    project: ([longitude = 0, latitude = 0]: Position): Point => [
      left + (longitude - west) * narrowing * scale,
      top + (north - latitude) * scale,
    ],
  };
}

function edgeKey(from: Position, to: Position): string {
  return `${from.join(",")} ${to.join(",")}`;
}

/** Several places as one, without the borders between them. */
function joinAreas(areas: readonly MapArea[]): Position[][] {
  const rings = areas.flatMap(({ geometry }) => geometry.coordinates.flat());

  if (areas.length === 1) {
    return rings;
  }

  const edges = new Map(
    rings.flatMap((ring) =>
      ring.slice(1).map((to, index) => {
        const from = ring[index] ?? to;
        return [edgeKey(from, to), { from, to }] as const;
      }),
    ),
  );

  const outside = [...edges.values()].filter(({ from, to }) => !edges.has(edgeKey(to, from)));
  const nextFrom = new Map<string, Position[]>();

  for (const { from, to } of outside) {
    nextFrom.set(from.join(","), [...(nextFrom.get(from.join(",")) ?? []), to]);
  }

  const joined: Position[][] = [];

  for (const { from } of outside) {
    const ring = [from];
    let next = nextFrom.get(from.join(","))?.pop();

    while (next) {
      ring.push(next);
      next = nextFrom.get(next.join(","))?.pop();
    }

    if (ring.length > 3) {
      joined.push(ring);
    }
  }

  return joined;
}

/** A shape that crosses the 180° meridian goes on past it instead of back across the whole map. */
function unwind(ring: readonly Position[]): Position[] {
  let turns = 0;

  return ring.map(([longitude = 0, latitude = 0], index) => {
    const before = ring[index - 1]?.[0] ?? longitude;
    turns -= Math.round((longitude - before) / FULL_TURN);
    return [longitude + turns * FULL_TURN, latitude];
  });
}

/** The same shape wherever the map shows it: a map can start on either side of the 180° meridian. */
function placesOf(ring: readonly Position[]): Position[][] {
  return [-FULL_TURN, 0, FULL_TURN].map((shift) =>
    ring.map(([longitude = 0, latitude = 0]) => [longitude + shift, latitude]),
  );
}

type Side = { cross: (from: Point, to: Point) => Point; holds: (point: Point) => boolean };

function createSide(axis: 0 | 1, limit: number, holdsBelow: boolean): Side {
  return {
    cross: (from, to) => {
      const share = (limit - from[axis]) / (to[axis] - from[axis]);
      return [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];
    },
    holds: (point) => (holdsBelow ? point[axis] <= limit : point[axis] >= limit),
  };
}

/** What's past the map's edge is cut off there. */
function cut(ring: Ring, sides: readonly Side[]): Ring {
  return sides.reduce<Ring>(
    (points, { cross, holds }) =>
      points.flatMap((to, index) => {
        const from = points.at(index - 1) ?? to;

        if (holds(from) === holds(to)) {
          return holds(to) ? [to] : [];
        }

        return holds(to) ? [cross(from, to), to] : [cross(from, to)];
      }),
    ring,
  );
}

function distanceTo([x, y]: Point, from: Point, to: Point): number {
  const [dx, dy] = [to[0] - from[0], to[1] - from[1]];
  const length = Math.hypot(dx, dy);

  return length === 0
    ? Math.hypot(x - from[0], y - from[1])
    : Math.abs(dy * x - dx * y + to[0] * from[1] - to[1] * from[0]) / length;
}

/** The same line with only the turns somebody can see (Douglas and Peucker's). */
function simplify(points: Ring): Ring {
  const [first, last] = [points[0], points.at(-1)];

  if (!first || !last || points.length < 3) {
    return points;
  }

  const far = points.reduce(
    (best, point, index) => {
      const distance = distanceTo(point, first, last);
      return distance > best.distance ? { distance, index } : best;
    },
    { distance: 0, index: 0 },
  );

  return far.distance < LEAST_TURN
    ? [first, last]
    : [
        ...simplify(points.slice(0, far.index + 1)).slice(0, -1),
        ...simplify(points.slice(far.index)),
      ];
}

function sizeOf(ring: Ring): number {
  const twice = ring.reduce((sum, [x, y], index) => {
    const [nextX, nextY] = ring[(index + 1) % ring.length] ?? [x, y];
    return sum + x * nextY - nextX * y;
  }, 0);

  return Math.abs(twice) / 2;
}

function toPath(rings: readonly Ring[]): string {
  return rings
    .map((ring) => `M${ring.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join("L")}Z`)
    .join("");
}

function drawAreas(view: LandView, areas: readonly PackedArea[]): string {
  const { box, project } = createProjection(view);

  const sides = [
    createSide(0, box.left, false),
    createSide(0, box.right, true),
    createSide(1, box.top, false),
    createSide(1, box.bottom, true),
  ];

  const rings = joinAreas(areas.map((area) => unpackArea(area)))
    .flatMap((ring) => placesOf(unwind(ring)))
    .map((ring) =>
      cut(
        ring.map((position) => project(position)),
        sides,
      ),
    )
    .filter((ring) => ring.length > 2)
    .toSorted((a, b) => sizeOf(b) - sizeOf(a))
    .filter((ring, index) => index === 0 || sizeOf(ring) > LEAST_ISLAND)
    .map((ring) => {
      // Cut in two first, since a ring ends where it starts and has no length to measure against.
      const half = Math.floor(ring.length / 2);
      return [...simplify(ring.slice(0, half + 1)), ...simplify(ring.slice(half)).slice(1)];
    });

  return toPath(rings);
}

/** A state has its country's code in front ("BR-SP"). */
function isRegion(code: string): boolean {
  return code.includes("-");
}

/**
 * Gives a drawing's places the outlines they really have: a program names them by code, since a
 * model that draws a country from memory gets it wrong.
 */
export async function drawLand(
  pictures: readonly string[],
): Promise<{ pictures: string[]; problems: string[] }> {
  const asked = pictures.flatMap((picture) => [...picture.matchAll(LAND)]);

  if (asked.length === 0) {
    return { pictures: [...pictures], problems: [] };
  }

  const views = asked.map(({ groups }) => readView(groups?.view ?? ""));
  const codes = new Set(asked.flatMap(({ groups }) => (groups?.codes ?? "").split(",")));
  const isWide = views.some((view) => view && view.east - view.west > WIDE_SPAN);

  const [countries, regions] = await Promise.all([
    loadCountries({ isWide }),
    [...codes].some((code) => isRegion(code)) ? loadRegions() : [],
  ]);

  const byCode = new Map([...countries, ...regions].map((area) => [area.code, area]));
  const unknown = [...codes].filter((code) => !byCode.has(code));
  const paths = new Map<string, string>();
  let room: number = DRAWING_LIMITS.markup;
  let work = MOST_WORK;

  const pathFor = (whole: string, view: LandView | null, names: readonly string[]) => {
    const known = paths.get(whole);
    const areas = [...new Set(names)].flatMap((code) => byCode.get(code) ?? []);

    // Paid before it's done, so a drawing that asks for too much stops here.
    work -= known === undefined ? sumOf(areas.map(({ lines }) => lines.length)) : 0;

    const isDrawn = view && areas.length > 0 && room > 0 && work > 0;
    const path = known ?? (isDrawn ? drawAreas(view, areas) : "");
    paths.set(whole, path);
    // Counted each time it's used, since each use is as long.
    room -= path.length;
    return room > 0 ? path : "";
  };

  const drawn = pictures.map((picture) =>
    picture.replaceAll(
      LAND,
      (whole: string, view: string, names: string) =>
        `d="${pathFor(whole, readView(view), names.split(","))}"`,
    ),
  );

  const isTooMuch =
    room <= 0 || work <= 0 || drawn.some(({ length }) => length > DRAWING_LIMITS.picture);

  return {
    pictures: isTooMuch ? [] : drawn,
    problems: [
      ...unknown.map((code) => `there's no country or state with the code “${code}”`),
      ...(views.includes(null)
        ? [
            "a map's edges aren't west, south, east and north in degrees, or its box isn't the drawing's",
          ]
        : []),
      ...(isTooMuch
        ? ["there's too much land: show fewer countries, or join them in one `Land`"]
        : []),
    ],
  };
}
