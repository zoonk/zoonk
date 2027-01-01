import { describe, expect, it } from "vitest";
import { areaAround, moveArea, resizeArea, ringWithin, toPicturePoint } from "./areas";

const whole = { height: 1, width: 1, x: 0, y: 0 };
const ring = { height: 0.1, width: 0.2, x: 0.4, y: 0.4 };

describe("the ring on a picture", () => {
  it("lands where it was pressed when only a part of the picture shows", () => {
    const frame = { height: 0.5, width: 0.5, x: 0.5, y: 0.5 };
    const point = toPicturePoint({ frame, point: { x: 0.5, y: 0.5 } });

    expect(areaAround({ point, size: { height: 0.1, width: 0.1 }, within: frame })).toStrictEqual({
      height: 0.1,
      width: 0.1,
      x: 0.7,
      y: 0.7,
    });
  });

  it("never leaves the picture", () => {
    expect(moveArea({ area: ring, by: { x: 2, y: -2 }, within: whole })).toStrictEqual({
      ...ring,
      x: 0.8,
      y: 0,
    });
  });

  it("keeps the opposite corner and never closes up", () => {
    expect(
      resizeArea({
        area: ring,
        by: { x: 0.9, y: 0.9 },
        corner: "topStart",
        least: { height: 0.05, width: 0.05 },
        within: whole,
      }),
    ).toStrictEqual({ height: 0.05, width: 0.05, x: 0.55, y: 0.45 });
  });

  it("goes once what it rings is out of the frame", () => {
    expect(ringWithin({ frame: { height: 1, width: 0.45, x: 0, y: 0 }, ring })).toBeNull();
    expect(ringWithin({ frame: { height: 1, width: 0.55, x: 0, y: 0 }, ring })?.width).toBe(0.15);
  });
});
