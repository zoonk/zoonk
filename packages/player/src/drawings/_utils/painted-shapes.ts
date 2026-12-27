import {
  type DrawingArea,
  type DrawingBook,
  type DrawingShape,
} from "@zoonk/core/library/drawings/drawing-contract";
import { type Ink, NO_INK, readInk } from "./drawing-ink";

type Halo = { color: Ink; width: number };

type Inks = { color: Ink; fill?: Ink; halo?: Halo; stroke?: Ink };

type Paint<TShape> = TShape extends DrawingShape
  ? Omit<TShape, keyof Inks> & Pick<Inks, Extract<keyof Inks, keyof TShape>>
  : never;

/** A shape with its colors in place of their indexes. */
export type PaintedShape = Paint<DrawingShape>;

export type PaintedShapeOf<TKind extends PaintedShape["kind"]> = Extract<
  PaintedShape,
  { kind: TKind }
>;

function paintShape(shape: DrawingShape, inks: readonly Ink[]): PaintedShape {
  const inkAt = (index: number | undefined) => (index === undefined ? undefined : inks[index]);

  switch (shape.kind) {
    case "box":
    case "path":
      return { ...shape, fill: inkAt(shape.fill), stroke: inkAt(shape.stroke) };
    case "image":
      return shape;
    case "text": {
      const { color, halo, ...rest } = shape;
      const haloInk = inkAt(halo?.color);

      return {
        ...rest,
        color: inkAt(color) ?? NO_INK,
        ...(halo && haloInk && { halo: { color: haloInk, width: halo.width } }),
      };
    }
    default:
      return shape satisfies never;
  }
}

const painted = new WeakMap<DrawingBook, PaintedShape[]>();

function paintAll(drawing: DrawingBook): PaintedShape[] {
  const known = painted.get(drawing);

  if (known) {
    return known;
  }

  const inks = drawing.colors.map((color) => readInk(color));
  const shapes = drawing.shapes.map((shape) => paintShape(shape, inks));
  painted.set(drawing, shapes);
  return shapes;
}

export function getPictureShapes(drawing: DrawingBook, picture: number): PaintedShape[] {
  const shapes = paintAll(drawing);
  return (drawing.pictures[picture]?.shapes ?? []).flatMap((index) => shapes[index] ?? []);
}

/** The picture a place comes to rest on: its film's last, or its own when nothing runs there. */
export function getEndPicture(drawing: DrawingBook, place: number): number {
  const at = drawing.places[place];
  return at?.film.at(-1)?.picture ?? at?.picture ?? 0;
}

/** What a move touches: every shape of one thing shares the id before the `/`. */
export function getOwner(id: string): string {
  return id.split("/")[0] ?? id;
}

export function getCenter({ height, width, x, y }: DrawingArea): { x: number; y: number } {
  return { x: x + width / 2, y: y + height / 2 };
}
