import "server-only";
import { type LessonMap } from "@zoonk/ai/tasks/images/lesson-map-schema";
import { DiagramFlawError } from "./diagram-shapes";
import { type MapFrame } from "./map-frame";
import {
  type MapRoom,
  TEXT_ROOM,
  boxAround,
  boxesAlong,
  findRoomBeside,
  findRoomInside,
  findRoomOver,
  grow,
  isClear,
  isInside,
  measurePatch,
} from "./map-room";
import { type LabelSize, shapeLabel } from "./map-text";
import { type Box, type PlacedLabel, moveLabel } from "./picture-labels";

type MapLabel = LessonMap["labels"][number];
type Place = MapLabel["place"];
type Point = { x: number; y: number };
type Size = { height: number; width: number };

export type MapRooms = {
  areas: ReadonlyMap<string, { middle: Point | null; room: MapRoom }>;
  /** The land a ship can't cross: its canals are open. */
  ashore: MapRoom;
  canvas: Size;
  covered: MapRoom;
  isLand: (place: { latitude: number; longitude: number }) => boolean;
  land: MapRoom;
  rivers: MapRoom;
  sea: MapRoom;
};

/** `lines` run from a name to its place: names keep off them, and they never cross each other. */
type Placing = { blocked: readonly Box[]; lines: readonly Box[]; placed: readonly PlacedLabel[] };

type Shapes = { pills: PlacedLabel[]; plain: PlacedLabel[] };

/** Several places under one name share one room. */
export function roomKey(codes: readonly string[]): string {
  return codes.join(" ");
}

export const MARK_RADIUS = 13;

const MARK_GAP = 14;

const FEW_LABELS = 6;

/** How far a name may slide from the spot it was given: far over open sea, little over land others share. */
const SURFACE_REACH = { land: 110, sea: 220 } as const;

/** A name asked for on several sides of something is written this far from itself. */
const REPEAT_APART = 150;

/** A place smaller than this can hardly be seen, so its name's line ends on a dot. */
const SPECK = { height: 16, width: 16 } as const;

/** What other names leave free around the spot a sea's or a river's name may need a line to. */
const SPOT = { height: 44, width: 44 } as const;

const POINTER_END = {
  margins: [...TEXT_ROOM.plenty, ...TEXT_ROOM.little, 0],
  size: { height: 8, width: 8 },
} as const;

/** Place names go where there's least choice first: a city's stays beside it, a sea's can slide. */
const ORDER: readonly Place["kind"][] = ["inside", "point", "area", "surface"];

function firstFit({
  find,
  shapes,
}: {
  find: (size: Size) => Point | null;
  shapes: readonly PlacedLabel[];
}): PlacedLabel | null {
  const fits = shapes.values().flatMap((label) => {
    const at = find(label.box);
    return at ? [moveLabel({ at, label })] : [];
  });

  return fits.next().value ?? null;
}

/** Every shape of the text is tried with plenty of room before any is squeezed in. */
function firstRoomy({
  find,
  shapes,
}: {
  find: (input: { margins: readonly number[]; size: Size }) => Point | null;
  shapes: readonly PlacedLabel[];
}): PlacedLabel | null {
  return (
    firstFit({ find: (size) => find({ margins: TEXT_ROOM.plenty, size }), shapes }) ??
    firstFit({ find: (size) => find({ margins: TEXT_ROOM.little, size }), shapes })
  );
}

type PlaceOne = { frame: MapFrame; placing: Placing; rooms: MapRooms; shapes: Shapes };

function placeWithLine({
  frame,
  placing: { blocked, lines },
  rooms,
  shapes,
  to,
}: PlaceOne & { to: Point }): PlacedLabel | null {
  const label = firstFit({
    find: (size) =>
      findRoomBeside({ blocked, covered: rooms.covered, lines, size, to, within: frame.box }),
    shapes: shapes.pills,
  });

  return label && { ...label, pointTo: to, pointer: "line" };
}

/** The roomiest spot well inside a place, clear of what's there already when it can be. */
export function findSpotInside({
  blocked,
  codes,
  frame,
  rooms,
}: {
  blocked: readonly Box[];
  codes: readonly string[];
  frame: MapFrame;
  rooms: MapRooms;
}): Point | null {
  const area = rooms.areas.get(roomKey(codes));

  if (!area?.middle) {
    return null;
  }

  const search = { ...POINTER_END, near: area.middle, room: area.room, within: frame.box };

  return (
    findRoomInside({ ...search, blocked }) ??
    findRoomInside({ ...search, blocked: [] }) ??
    area.middle
  );
}

/** Written inside the place, or beside it with a line when it's too small. */
function placeAreaName({
  codes,
  ...input
}: PlaceOne & { codes: readonly string[] }): PlacedLabel | null {
  const { frame, placing, rooms, shapes } = input;
  const area = rooms.areas.get(roomKey(codes));

  if (!area?.middle) {
    return null;
  }

  const search = { near: area.middle, room: area.room, within: frame.box };

  const inside = firstRoomy({
    find: (text) => findRoomInside({ ...search, ...text, blocked: placing.blocked }),
    shapes: shapes.plain,
  });

  const over = firstFit({
    find: (size) =>
      findRoomOver({ ...search, blocked: placing.blocked, covered: rooms.covered, size }),
    shapes: shapes.pills,
  });

  if (inside ?? over) {
    return inside ?? over;
  }

  const to = findSpotInside({ blocked: placing.blocked, codes, frame, rooms });
  const named = to && placeWithLine({ ...input, to });
  const isSpeck = to && area.room(boxAround({ at: to, size: SPECK })) < 1;
  return isSpeck ? named && { ...named, pointer: "dot" } : named;
}

function spotsAround({ at, size }: { at: Point; size: Size }): Point[] {
  const across = MARK_RADIUS + MARK_GAP + size.width / 2;
  const down = MARK_RADIUS + MARK_GAP + size.height / 2;

  return [
    { x: at.x + across, y: at.y },
    { x: at.x - across, y: at.y },
    { x: at.x, y: at.y - down },
    { x: at.x, y: at.y + down },
    { x: at.x + across, y: at.y - down },
    { x: at.x - across, y: at.y - down },
    { x: at.x + across, y: at.y + down },
    { x: at.x - across, y: at.y + down },
  ];
}

function placePointName({ at, ...input }: PlaceOne & { at: Point }): PlacedLabel | null {
  const { frame, placing, rooms, shapes } = input;
  const taken = [...placing.blocked, ...placing.lines];

  const beside = firstFit({
    find: (size) => {
      const river = (spot: Point) => rooms.rivers(boxAround({ at: spot, size }));

      const clear = spotsAround({ at, size }).filter((spot) => {
        const box = boxAround({ at: spot, size });
        return isInside({ box, within: frame.box }) && isClear({ blocked: taken, box });
      });

      return clear.toSorted((first, second) => river(first) - river(second))[0] ?? null;
    },
    shapes: shapes.pills,
  });

  return beside ?? placeWithLine({ ...input, to: at });
}

function placeInsideName({
  codes,
  ...input
}: PlaceOne & { codes: readonly string[] }): PlacedLabel | null {
  const { frame, rooms } = input;
  const at = findSpotInside({ blocked: [], codes, frame, rooms });
  return at && placePointName({ ...input, at });
}

/**
 * Written across the sea or the land it names, or with a line when there's no room on it. A spot the
 * view doesn't reach, as a sea's may not in an enlarged part, is named on the part it does show.
 */
function placeSurfaceName({
  place,
  ...input
}: PlaceOne & { place: Extract<Place, { kind: "surface" }> }): PlacedLabel | null {
  const { frame, placing, rooms, shapes } = input;
  const at = frame.place(place);
  const near = at ?? frame.near(place);

  const ground = rooms.isLand(place) ? "land" : "sea";
  const patch = at && measurePatch({ at, canvas: rooms.canvas, room: rooms[ground] });

  const across = firstRoomy({
    find: (text) =>
      findRoomInside({
        ...text,
        blocked: placing.blocked,
        near,
        reach: at ? SURFACE_REACH[ground] : Infinity,
        room: patch ?? rooms[ground],
        share: 1,
        within: frame.box,
      }),
    shapes: shapes.plain,
  });

  return across ?? (at && placeWithLine({ ...input, to: at }));
}

function placeName({ place, ...input }: PlaceOne & { place: Place }): PlacedLabel | null {
  if (place.kind === "area") {
    return placeAreaName({ ...input, codes: place.codes });
  }

  if (place.kind === "inside") {
    return placeInsideName({ ...input, codes: place.codes });
  }

  if (place.kind === "surface") {
    return placeSurfaceName({ ...input, place });
  }

  const at = place.kind === "point" ? input.frame.place(place) : null;
  return at && placePointName({ ...input, at });
}

export async function placeMapLabels({
  blocked,
  canvas,
  frame,
  isInset,
  labels,
  rooms,
}: {
  blocked: readonly Box[];
  canvas: Size;
  frame: MapFrame;
  isInset: boolean;
  labels: readonly MapLabel[];
  rooms: MapRooms;
}): Promise<readonly PlacedLabel[]> {
  const sizes: LabelSize[] =
    isInset || labels.length > FEW_LABELS ? ["small"] : ["medium", "small"];

  const shaped = await Promise.all(
    ORDER.flatMap((kind) => labels.filter(({ place }) => place.kind === kind)).map(
      async ({ place, text }) => {
        const [pills, plain] = await Promise.all([
          shapeLabel({ canvas, sizes, style: "pill", text }),
          shapeLabel({ canvas, sizes, style: "plain", text }),
        ]);

        const at = place.kind === "surface" ? frame.place(place) : null;
        return { place, shapes: { pills, plain }, spot: at && boxAround({ at, size: SPOT }), text };
      },
    ),
  );

  return shaped.reduce<Placing>(
    ({ blocked: taken, lines, placed }, { place, shapes, spot, text }) => {
      const spots = shaped.flatMap((other) =>
        other.spot && other.spot !== spot ? other.spot : [],
      );

      const again = placed
        .filter((other) => other.text.replaceAll("\n", " ") === text)
        .map(({ box }) => grow({ box, by: REPEAT_APART }));

      const label =
        [[...taken, ...spots, ...again], [...taken, ...spots], taken]
          .values()
          .map((full) => {
            const placing = { blocked: full, lines, placed };
            return placeName({ frame, place, placing, rooms, shapes });
          })
          .find((found) => found !== null) ?? null;

      if (!label) {
        throw new DiagramFlawError(
          `there's no room for "${text}": give it a place inside the view, or a view with more space around it`,
        );
      }

      const line = label.pointTo ? boxesAlong({ from: label, to: label.pointTo }) : [];

      return {
        blocked: [...taken, label.box],
        lines: [...lines, ...line],
        placed: [...placed, label],
      };
    },
    { blocked, lines: [], placed: [] },
  ).placed;
}
