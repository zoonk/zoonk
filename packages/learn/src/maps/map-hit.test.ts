import { describe, expect, it } from "vitest";
import { pickMapRegion } from "./map-hit";

const big = { box: { height: 200, width: 200, x: 0, y: 0 }, id: "big" };
const tiny = { box: { height: 5, width: 8, x: 100, y: 100 }, id: "tiny" };
const other = { box: { height: 6, width: 6, x: 130, y: 100 }, id: "other" };

describe(pickMapRegion, () => {
  it("picks the listed region under the finger", () => {
    expect(pickMapRegion({ hitId: "big", point: { x: 104, y: 102 }, regions: [big, tiny] })).toBe(
      "big",
    );
  });

  it("picks the nearest small region beside a tap that missed every listed region", () => {
    expect(
      pickMapRegion({ hitId: null, point: { x: 112, y: 104 }, regions: [big, tiny, other] }),
    ).toBe("tiny");
  });

  it("ignores a hit on a region the map doesn't list", () => {
    expect(pickMapRegion({ hitId: "neighbor", point: { x: 133, y: 103 }, regions: [other] })).toBe(
      "other",
    );
  });

  it("never picks a small region too far away or a large one beside the tap", () => {
    expect(
      pickMapRegion({ hitId: null, point: { x: 200, y: 300 }, regions: [big, tiny] }),
    ).toBeNull();

    expect(pickMapRegion({ hitId: null, point: { x: 210, y: 100 }, regions: [big] })).toBeNull();
  });
});
