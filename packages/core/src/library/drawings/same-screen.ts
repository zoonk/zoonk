import { isDeepStrictEqual } from "node:util";
import { type JsonValue, isJsonObject } from "@zoonk/utils/json";
import { type DrawingBook, type DrawingShape } from "./drawing-contract";

/** A screen's content, or a lesson's map, with the drawing it's on. */
export type ScreenOnDrawing = { book: DrawingBook; content: object };

/** A shape no element of the program owns has a number for a name, which another program counts anew. */
const UNNAMED = "~";

function createLooks({ colors, pictures, places, shapes }: DrawingBook) {
  const inkOf = (index: number | undefined) => (index === undefined ? null : colors[index]);

  const paint = (shape: DrawingShape) => ({
    ...shape,
    ...("color" in shape && { color: inkOf(shape.color) }),
    ...("fill" in shape && { fill: inkOf(shape.fill) }),
    ...("halo" in shape &&
      shape.halo && { halo: { ...shape.halo, color: inkOf(shape.halo.color) } }),
    ...("stroke" in shape && { stroke: inkOf(shape.stroke) }),
    id: shape.id.startsWith(UNNAMED) ? UNNAMED : shape.id,
  });

  const pictureOf = (index: number) =>
    (pictures[index]?.shapes ?? []).flatMap((at) => {
      const shape = shapes[at];
      return shape ? [paint(shape)] : [];
    });

  const reach = (start: number, moves: JsonValue | undefined): number[] => {
    const seen = new Set([start]);

    for (const at of seen) {
      for (const move of places[at]?.moves ?? []) {
        if (!Array.isArray(moves) || moves.includes(move.id)) {
          const next = move.kind === "tap" ? [move.to] : move.stops.map(({ to }) => to);
          next.forEach((to) => seen.add(to));
        }
      }
    }

    return [...seen];
  };

  return {
    /** What a place shows and plays, whatever its number. */
    lookOf: (index: number): string => {
      const place = places[index];

      return JSON.stringify(
        place && {
          film: place.film.map((frame) => ({ ...frame, picture: pictureOf(frame.picture) })),
          label: place.label,
          picture: pictureOf(place.picture),
        },
      );
    },
    reach,
    wordOf: (id: JsonValue): string => {
      const shape = shapes.find((one) => one.id === id);
      return shape?.kind === "text" ? shape.text : "";
    },
  };
}

type Looks = ReturnType<typeof createLooks>;

/** What the screen says and shows, with each number that points into its drawing replaced by what's there. */
function unfold(value: JsonValue, looks: Looks, key = ""): JsonValue {
  if (typeof value === "number") {
    return key === "place" || key === "places" || key === "start" ? looks.lookOf(value) : value;
  }

  if (Array.isArray(value)) {
    const all = value.map((entry) => unfold(entry, looks, key));
    // Their order is the program's own, and says nothing.
    return key === "places" ? all.map(String).toSorted() : all;
  }

  if (typeof value === "string") {
    const isMark = key === "marks" || key === "afterMarks";
    return isMark ? looks.wordOf(value) : value;
  }

  return isJsonObject(value)
    ? Object.fromEntries(
        Object.entries(value).map(([name, entry]) => [
          name,
          name === "drawing" ? null : unfold(entry, looks, name),
        ]),
      )
    : value;
}

/** Everywhere a finger can take a try, since a learner sees those too and no answer has to name them. */
function wayOf(drawn: JsonValue | undefined, looks: Looks): JsonValue {
  return isJsonObject(drawn) && drawn.kind === "try" && typeof drawn.start === "number"
    ? looks
        .reach(drawn.start, drawn.moves)
        .map((place) => looks.lookOf(place))
        .toSorted()
    : null;
}

function readScreen({ book, content }: ScreenOnDrawing): JsonValue | null {
  const looks = createLooks(book);
  return isJsonObject(content) ? [unfold(content, looks), wayOf(content.drawn, looks)] : null;
}

/** Whether a learner would read and see the same on both, though one's drawing was made again. */
export function isSameScreen(one: ScreenOnDrawing, other: ScreenOnDrawing): boolean {
  return isDeepStrictEqual(readScreen(one), readScreen(other));
}
