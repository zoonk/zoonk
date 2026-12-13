import { describe, expect, it } from "vitest";
import { readLevelTestRanges } from "./level-test-ranges";

describe(readLevelTestRanges, () => {
  it("reads the ranges a saved result holds", () => {
    const ranges = { listening: { high: "B1", low: "A2" }, reading: { high: "B2", low: "B1" } };

    expect(readLevelTestRanges({ end: "check_passed", ranges })).toStrictEqual(ranges);
  });

  it.each([
    { ranges: { speaking: { high: "B1", low: "A2" } } },
    { ranges: { reading: { high: "Z9", low: "A2" } } },
    { ranges: "B1" },
    {},
    null,
  ])("reads nothing from a result that isn't one", (result) => {
    expect(readLevelTestRanges(result)).toBeUndefined();
  });
});
