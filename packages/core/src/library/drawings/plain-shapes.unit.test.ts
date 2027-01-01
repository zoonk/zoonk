import { describe, expect, it } from "vitest";
import { toPlain } from "./plain-shapes";

const box = { fill: "page", kind: "box" as const, width: 150 };

describe(toPlain, () => {
  it("draws a box things go in, and leaves out the card around a value set later on", () => {
    const shapes = [
      { ...box, height: 76, id: "bin/rect0:box" },
      { ...box, height: 62, id: "value/rect0:box" },
      { id: "value/text0:words0", kind: "text" as const },
      { ...box, height: 62, id: "scenery/rect0:box" },
    ];

    const plain = toPlain({
      isPage: (fill?: string) => fill === "page",
      shapes,
      touchable: new Set(["bin", "value"]),
    });

    expect(plain.map(({ id }) => id)).toStrictEqual([
      "bin/rect0:box",
      "value/text0:words0",
      "scenery/rect0:box",
    ]);
  });
});
