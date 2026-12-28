import { describe, expect, it } from "vitest";
import { type DrawingBook, type DrawingShape } from "./drawing-contract";
import { withPictures } from "./told-apart";

const part = { height: 100, width: 200, x: 0, y: 0 };

function bookOf(places: DrawingShape[][]): DrawingBook {
  const shapes = places.flat();

  return {
    colors: [],
    height: 100,
    pictures: places.map((own) => ({
      shapes: own.map((shape) => shapes.indexOf(shape)),
      spots: [],
    })),
    places: places.map((_, picture) => ({ film: [], label: "", moves: [], picture })),
    shapes,
    width: 200,
  };
}

function words(text: string): DrawingShape {
  return {
    color: 0,
    id: "words",
    kind: "text",
    size: 14,
    text,
    weight: 600,
    width: 90,
    x: 5,
    y: 30,
  };
}

function bar(height: number): DrawingShape {
  return { fill: 0, height, id: "bar", kind: "box", width: 40, x: 5, y: 40 };
}

const endings = [
  { groupId: "a", part, place: 0 },
  { groupId: "b", part, place: 1 },
];

describe(withPictures, () => {
  it("leaves the pictures out when only the example's own sentence differs", () => {
    const book = bookOf([
      [bar(20), words("The square needs trees.")],
      [words("The heat there is unbearable."), bar(20)],
    ]);

    expect(withPictures(book, endings)).toStrictEqual([
      { groupId: "a", place: 0 },
      { groupId: "b", place: 1 },
    ]);
  });

  it("keeps them when what's drawn or a short label differs", () => {
    expect(withPictures(bookOf([[bar(20)], [bar(40)]]), endings)).toStrictEqual(endings);
    expect(withPictures(bookOf([[words("4")], [words("8")]]), endings)).toStrictEqual(endings);
  });
});
