import "server-only";
import {
  type DrawingBook,
  type DrawingMove,
  type DrawingShape,
  drawingBookSchema,
} from "./drawing-contract";
import { PLACE_LINE, linePlaces } from "./line-places";
import { markHandles } from "./mark-handles";
import { type Stage } from "./page/open-stage";
import { type FlatPicture, type FlatShape } from "./page/scripts/flat-picture";
import { PANEL } from "./page/sheet";
import { type RecordedDrawing, type RecordedPlace } from "./program/record-drawing";

export type PackedDrawing = {
  book: DrawingBook;
  icons: string[];
  /** Where each state is in the book's `places`, by the state's key. */
  placeOf: ReadonlyMap<string, number>;
  problems: string[];
};

type Sides<T> = { day: T | null; night: T | null };

/** The same picture by day and by night, as one: each shape once, with both of its looks. */
function pairShapes({ day, night }: { day: FlatPicture; night: FlatPicture }): Sides<FlatShape>[] {
  const dark = new Map(night.shapes.map((shape) => [shape.id, shape]));
  const light = new Set(day.shapes.map((shape) => shape.id));
  const pairs: Sides<FlatShape>[] = [];
  let next = 0;

  // What's there only at night keeps its place in the pile.
  const addNightOnly = () => {
    for (
      let shape = night.shapes[next];
      shape && !light.has(shape.id);
      shape = night.shapes[next]
    ) {
      pairs.push({ day: null, night: shape });
      next += 1;
    }
  };

  for (const shape of day.shapes) {
    addNightOnly();
    pairs.push({ day: shape, night: dark.get(shape.id) ?? shape });
    next += night.shapes[next]?.id === shape.id ? 1 : 0;
  }

  addNightOnly();
  return pairs;
}

/** Keeps one of each value and says where it is. */
function shelf<T>() {
  const items: T[] = [];
  const places = new Map<string, number>();

  return {
    items,
    put: (item: T): number => {
      const key = JSON.stringify(item);
      const known = places.get(key);

      if (known !== undefined) {
        return known;
      }

      places.set(key, items.length);
      items.push(item);
      return items.length - 1;
    },
  };
}

const shapeSchema = drawingBookSchema.shape.shapes.element;

const PAINTED = ["color", "fill", "stroke"] as const;

type Painted = Partial<Record<(typeof PAINTED)[number], string | undefined>> & {
  halo?: { color: string; width: number } | undefined;
};

function looksOf(shape: FlatShape | null): Painted {
  return shape && shape.kind !== "image" ? shape : {};
}

function createPainter() {
  const colors = shelf<DrawingBook["colors"][number]>();
  const names = shelf<string>();

  const paint = (day: string | undefined, night: string | undefined) =>
    day || night ? colors.put({ day: day ?? null, night: night ?? null }) : undefined;

  /** Colors become numbers, and the long name of a shape no element owns becomes a short one. */
  const toShape = ({ day, night }: Sides<FlatShape>): DrawingShape | null => {
    const shape = day ?? night;

    if (!shape) {
      return null;
    }

    const light = looksOf(day);
    const dark = looksOf(night);
    const halo = paint(light.halo?.color, dark.halo?.color);

    const painted = {
      ...shape,
      ...Object.fromEntries(PAINTED.map((name) => [name, paint(light[name], dark[name])])),
      halo:
        halo === undefined ? undefined : { color: halo, width: (light.halo ?? dark.halo)?.width },
      id: shape.id.startsWith("~") ? `~${String(names.put(shape.id))}` : shape.id,
    };

    return shapeSchema.parse(
      Object.fromEntries(Object.entries(painted).filter(([, value]) => value !== undefined)),
    );
  };

  return { addColor: colors.put, colors: colors.items, toShape };
}

function toMoves(
  { moves }: RecordedPlace,
  placeOf: ReadonlyMap<string, number>,
): DrawingBook["places"][number]["moves"] {
  return moves.flatMap(({ id, label, stops, to }): DrawingMove[] => {
    if (stops) {
      const all = stops.flatMap((stop) => {
        const place = placeOf.get(stop.to);
        return place === undefined ? [] : [{ label: stop.label, to: place }];
      });

      return all.length > 1 ? [{ id, kind: "drag", label, stops: all }] : [];
    }

    const place = to === undefined ? undefined : placeOf.get(to);
    return place === undefined ? [] : [{ id, kind: "tap", label, to: place }];
  });
}

/** Turns a drawing that passed its checks into what an app plays. */
export async function packDrawing({
  drawing,
  stage,
}: {
  drawing: RecordedDrawing;
  stage: Stage;
}): Promise<PackedDrawing> {
  const entries = Object.entries(drawing.places);
  const placeOf = new Map(entries.map(([key], index) => [key, index]));
  const flat = await stage.flatten(drawing.pictures);
  const { addColor, colors, toShape } = createPainter();
  const shapes = shelf<DrawingShape>();
  const touched = new Set(entries.flatMap(([, { moves }]) => moves.map(({ id }) => id)));

  const pictures = flat.map((sides) => ({
    shapes: pairShapes(sides).flatMap((pair) => {
      const shape = toShape(pair);
      return shape ? [shapes.put(shape)] : [];
    }),
    spots: Object.entries(sides.day.spots).flatMap(([id, area]) =>
      touched.has(id) ? [{ ...area, id }] : [],
    ),
  }));

  const line = addColor(PLACE_LINE);

  const book = drawingBookSchema.parse({
    colors,
    // One height for all of them, so nothing under the drawing ever moves.
    height: Math.ceil(Math.max(...flat.map(({ day }) => day.height))),
    pictures,
    places: entries.map(([, place]) => ({
      film: place.film.map(({ ms, picture, sound, steady }) => ({
        ms,
        picture,
        ...(sound && { sound }),
        ...(steady && { steady: true }),
      })),
      label: place.label,
      moves: toMoves(place, placeOf),
      picture: place.picture,
    })),
    shapes: linePlaces({
      colors,
      line,
      shapes: markHandles({ colors, shapes: shapes.items, touched }),
      touched,
    }),
    width: PANEL.width,
  });

  return {
    book,
    icons: [
      ...new Set(book.shapes.flatMap((shape) => (shape.kind === "image" ? [shape.icon] : []))),
    ],
    placeOf,
    problems: [...new Set(flat.flatMap(({ day }) => day.problems))],
  };
}
