import { type DrawingBook } from "@zoonk/core/library/drawings/drawing-contract";
import { describe, expect, it } from "vitest";
import { blendShapes } from "./blend-shapes";
import { getPictureShapes } from "./painted-shapes";

type Shape = DrawingBook["shapes"][number];

const BOX = { fill: 0, height: 10, id: "a", kind: "box", width: 10, x: 0, y: 0 } as const;
const WORDS = { color: 0, size: 14, weight: 600, width: 40, x: 0, y: 20 };

function words(text: string): Shape {
  return { ...WORDS, id: "words", kind: "text", text };
}

function blend(from: Shape[], to: Shape[], progress: number) {
  const drawing: DrawingBook = {
    colors: [
      { day: "#000000ff", night: "#ffffffff" },
      { day: "#c8c8c8ff", night: null },
    ],
    height: 100,
    pictures: [
      { shapes: from.map((_, index) => index), spots: [] },
      { shapes: to.map((_, index) => from.length + index), spots: [] },
    ],
    places: [],
    shapes: [...from, ...to],
    width: 100,
  };

  return blendShapes(getPictureShapes(drawing, 0), getPictureShapes(drawing, 1), progress);
}

describe(blendShapes, () => {
  it("moves, grows and recolors what has the same id, by day and by night", () => {
    const [box] = blend([BOX], [{ ...BOX, fill: 1, width: 30, x: 100 }], 0.5);

    expect(box).toMatchObject({
      fill: { day: [100, 100, 100, 1], night: [255, 255, 255, 0.5] },
      height: 10,
      width: 20,
      x: 50,
    });
  });

  it("bends an outline into one with the same steps, and melts it into any other", () => {
    const line = { id: "line", kind: "path", outline: "M0 0L10 -4", stroke: 0 } as const;

    expect(blend([line], [{ ...line, outline: "M10 0L20 4" }], 0.5)).toMatchObject([
      { outline: "M5.00 0.00L15.00 0.00" },
    ]);

    expect(blend([line], [{ ...line, outline: "M0 0C1 1 2 2 3 3" }], 0.75)).toMatchObject([
      { id: "line~", opacity: 0.5, outline: "M0 0L10 -4" },
      { id: "line", opacity: 1, outline: "M0 0C1 1 2 2 3 3" },
    ]);
  });

  it("counts a number on in its place, and never draws two different words together", () => {
    expect(blend([words("sobe 42 cm")], [words("sobe 21 cm")], 0.6)).toMatchObject([
      { id: "words", text: "sobe 21 cm" },
    ]);

    const visible = blend([words("leve")], [words("pesada")], 0.4).filter(
      ({ opacity = 1 }) => opacity > 0,
    );

    expect(visible).toStrictEqual([]);
  });

  it("fades what's gone from its own depth and what's new in its place", () => {
    const [under, over] = [
      { ...BOX, id: "under" },
      { ...BOX, id: "over" },
    ];

    expect(blend([under, { ...BOX, id: "gone" }, over], [under, over, BOX], 0.25)).toMatchObject([
      { id: "under" },
      { id: "gone", opacity: 0.5 },
      { id: "over" },
      { id: "a", opacity: 0.25 },
    ]);
  });
});
