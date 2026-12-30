import { describe, expect, it } from "vitest";
import { type DrawingBook } from "./drawing-contract";
import { isSameScreen } from "./same-screen";

const button = { height: 44, kind: "box" as const, width: 80, y: 0 };
const LEFT = { ...button, id: "left/", x: 0 };
const RIGHT = { ...button, id: "right/", x: 100 };

const spot = { height: 44, round: 8, width: 80, y: 0 };

const spots = [
  { ...spot, id: "left", x: 0 },
  { ...spot, id: "right", x: 100 },
];

const tap = (id: string, to: number) => ({ id, kind: "tap" as const, label: "Pick", to });

/** Two buttons that look alike, each leading to an end of its own, and a film after the first pick. */
const book: DrawingBook = {
  colors: [{ day: "#000000ff", night: "#ffffffff" }],
  height: 100,
  pictures: [
    { shapes: [0, 1], spots },
    { shapes: [0], spots },
    { shapes: [1], spots },
  ],
  places: [
    {
      film: [{ ms: 100, picture: 1 }],
      label: "Start",
      moves: [tap("left", 1), tap("right", 2)],
      picture: 0,
    },
    { film: [{ ms: 100, picture: 1 }], label: "Left", moves: [], picture: 1 },
    { film: [{ ms: 100, picture: 2 }], label: "Right", moves: [], picture: 2 },
  ],
  shapes: [LEFT, RIGHT],
  width: 329,
};

const attempt = { drawn: { drawing: "one", kind: "try", start: 0 } };
const map = { ideas: [{ cases: [{ part: { height: 10, width: 10, x: 0, y: 0 }, place: 1 }] }] };

function isSame(content: object, changed: Partial<DrawingBook>): boolean {
  return isSameScreen({ book, content }, { book: { ...book, ...changed }, content });
}

describe(isSameScreen, () => {
  it("sees a try that answers a finger differently, though it's drawn the same", () => {
    const [start, ...ends] = book.places;
    const [opening, afterFilm, ...rest] = book.pictures;

    if (!start || !opening || !afterFilm) {
      throw new Error("The test's drawing has a start and its film");
    }

    const swapped = [{ ...start, moves: [tap("left", 2), tap("right", 1)] }, ...ends];
    const smaller = { ...afterFilm, spots: spots.map((one) => ({ ...one, width: 20 })) };

    expect(isSame(attempt, { places: swapped })).toBe(false);
    expect(isSame(attempt, { pictures: [opening, smaller, ...rest] })).toBe(false);
  });

  it("sees a drawing's height only where the whole drawing is shown", () => {
    expect(isSame(attempt, { height: 120 })).toBe(false);
    expect(isSame(map, { height: 120 })).toBe(true);
  });

  it("doesn't see what a learner can't: a color nothing uses, or a place nothing can touch", () => {
    const unused = { day: "#ff0000ff", night: null };
    const untouched = { ...spot, id: "off", x: 200 };

    expect(isSame(attempt, { colors: [...book.colors, unused] })).toBe(true);

    expect(
      isSame(attempt, {
        pictures: book.pictures.map((one) => ({ ...one, spots: [untouched, ...one.spots] })),
      }),
    ).toBe(true);
  });
});
