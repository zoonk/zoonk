import {
  type DrawingArea,
  type DrawingBook,
  type DrawingMove,
} from "@zoonk/core/library/drawings/drawing-contract";
import { type Point, nearestAlong } from "./drag-way";
import { type Ink, isColorful } from "./drawing-ink";
import { type PaintedShape, getCenter, getOwner } from "./painted-shapes";

export type DragMove = Extract<DrawingMove, { kind: "drag" }>;
export type TapMove = Extract<DrawingMove, { kind: "tap" }>;

/** Where a finger can touch a thing, in the drawing's own units. */
export type Spot = DrawingArea & { id: string; round: number };

const NO_SPOT = { height: 44, round: 0, width: 44, x: 0, y: 0 };

export function getSpot(drawing: DrawingBook, picture: number, id: string): Spot {
  const spot = drawing.pictures[picture]?.spots.find((item) => item.id === id);
  return spot ?? { ...NO_SPOT, id };
}

/** Where the thing stands at each of its stops. */
export function getDragWay(drawing: DrawingBook, { id, stops }: DragMove): Point[] {
  return stops.map(({ to }) => getCenter(getSpot(drawing, drawing.places[to]?.picture ?? 0, id)));
}

export function getDragPosition({
  drawing,
  move,
  place,
  spot,
}: {
  drawing: DrawingBook;
  move: DragMove;
  place: number;
  spot: Spot;
}): number {
  const stop = move.stops.findIndex(({ to }) => to === place);
  return stop === -1 ? nearestAlong(getDragWay(drawing, move), getCenter(spot)) : stop;
}

/** What's touched stands where the film left it, unless the film took it off the drawing. */
export function getSpotsPicture({
  drawing,
  hasPlayed,
  place,
}: {
  drawing: DrawingBook;
  hasPlayed: boolean;
  place: number;
}): number {
  const { film = [], moves = [], picture = 0 } = drawing.places[place] ?? {};
  const end = film.at(-1)?.picture ?? picture;
  const spots = new Set(drawing.pictures[end]?.spots.map(({ id }) => id));
  return hasPlayed && moves.every(({ id }) => spots.has(id)) ? end : picture;
}

const RING_ROOM = 14;

function touch(one: DrawingArea, other: DrawingArea): boolean {
  return (
    one.x - RING_ROOM < other.x + other.width &&
    other.x - RING_ROOM < one.x + one.width &&
    one.y - RING_ROOM < other.y + other.height &&
    other.y - RING_ROOM < one.y + one.height
  );
}

const MAX_RINGS = 2;

export function haveRoomForRings(spots: readonly Spot[]): boolean {
  return (
    spots.length <= MAX_RINGS &&
    !spots.some((spot, index) => spots.slice(index + 1).some((other) => touch(spot, other)))
  );
}

const SAME_SIZE = 4;

/** A ring takes the corners of the box it goes around, even when the id is on what holds the box. */
export function fitRing(spot: Spot, shapes: readonly PaintedShape[]): Spot {
  const box = shapes.find(
    (shape) =>
      shape.kind === "box" &&
      !shape.corners &&
      getOwner(shape.id) === spot.id &&
      Math.abs(shape.width - spot.width) < SAME_SIZE &&
      Math.abs(shape.height - spot.height) < SAME_SIZE,
  );

  return box?.kind === "box" ? { ...spot, round: Math.max(1, box.round ?? 0) } : spot;
}

const LEAST_KNOB = 14;
const MOST_KNOB = 34;

function isKnob(shape: PaintedShape): boolean {
  return (
    shape.kind === "box" &&
    Math.abs(shape.width - shape.height) < 2 &&
    shape.width >= LEAST_KNOB &&
    shape.width <= MOST_KNOB &&
    (shape.round ?? 0) >= shape.width / 2 - 1
  );
}

/** The round knob of a thing on a track: how far it is from the thing's middle, and its own color. */
export function findKnob(
  spot: Spot,
  shapes: readonly PaintedShape[],
): (Point & { ink: Ink | undefined }) | null {
  const own = shapes.filter((shape) => getOwner(shape.id) === spot.id);

  const knob = own.some((shape) => shape.kind === "image")
    ? null
    : own.find((shape) => isKnob(shape));

  if (knob?.kind !== "box") {
    return null;
  }

  const [center, middle] = [getCenter(knob), getCenter(spot)];

  return {
    ink: [knob.fill, knob.stroke].find((ink) => ink && isColorful(ink)),
    x: center.x - middle.x,
    y: center.y - middle.y,
  };
}

/** Letters with their tails, as a part of their size. */
const WORDS_HEIGHT = 1.3;

/** Whether a ring around the spot would pass over these words. */
export function crossesRing(shape: PaintedShape, rings: readonly Spot[]): boolean {
  if (shape.kind !== "text") {
    return false;
  }

  const { size, width, x, y } = shape;
  const words = { height: size * WORDS_HEIGHT, width, x, y: y - size };
  return rings.some((ring) => touch(words, ring));
}
