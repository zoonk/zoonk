import { describe, expect, it } from "vitest";
import { type DrawingBook } from "./drawing-contract";
import { findCrossed, measureRoom } from "./word-room";

const LETTER = 10;

const word = (text: string, x: number, attrs: { anchor?: "end" | "middle"; y?: number } = {}) => ({
  color: 0,
  id: text,
  kind: "text" as const,
  size: 16,
  text,
  weight: 400,
  width: text.length * LETTER,
  x,
  y: 50,
  ...attrs,
});

const box = (x: number, width: number) => ({
  height: 40,
  id: `box ${x}`,
  kind: "box" as const,
  width,
  x,
  y: 25,
});

function book(...shapes: DrawingBook["shapes"]): DrawingBook {
  return {
    colors: [{ day: "#000000ff", night: null }],
    height: 200,
    pictures: [{ shapes: shapes.map((_, index) => index), spots: [] }],
    places: [{ film: [{ ms: 1, picture: 0 }], label: "", moves: [], picture: 0 }],
    shapes,
    width: 300,
  };
}

describe(measureRoom, () => {
  it("gives a word its box, less where it's in the middle of it", () => {
    const room = measureRoom(
      book(box(0, 128), word("refund", 34, { anchor: "middle" }), box(140, 128), word("fix", 144)),
    );

    // 60 wide with 34 on each side, and 30 wide with 94 after it, each less a gap and the edge.
    expect(Object.fromEntries(room)).toStrictEqual({ fix: 11, refund: 10 });
  });

  it("stops at its neighbor, and takes the tightest of the pictures it's in", () => {
    const tight = book(word("day", 10), word("later", 74), word("day", 10, { y: 150 }));

    expect(measureRoom(tight).get("day")).toBe(6);
  });

  it("stops at a bar beside it", () => {
    const beside = book(word("length", 10), { ...box(104, 100), fill: 0 });

    expect(measureRoom(beside).get("length")).toBe(9);
  });
});

describe(findCrossed, () => {
  const bar = { ...box(104, 100), fill: 0 };

  it("finds a word that runs into a bar, and not one that did before it was changed", () => {
    const [before, now] = [book(word("length", 10), bar), book(word("comprimento", 10), bar)];

    expect(findCrossed({ before, now })).toStrictEqual([
      "“comprimento” runs into the shape beside it",
    ]);

    expect(findCrossed({ before: now, now })).toStrictEqual([]);
  });

  it("leaves a word alone that's whole inside a shape, or beside it", () => {
    const now = book(word("fix", 120), word("length", 10), bar);

    expect(findCrossed({ before: book(bar), now })).toStrictEqual([]);
  });
});
