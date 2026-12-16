import { describe, expect, it } from "vitest";
import { getBandFill, getRangeStates } from "./level-scale";

describe(getRangeStates, () => {
  it("credits only levels below the estimate and marks every possible level", () => {
    expect(getRangeStates({ high: "C2", low: "B1" }).map(({ state }) => state)).toStrictEqual([
      "done",
      "done",
      "current",
      "current",
      "current",
      "current",
    ]);
  });

  it("distinguishes a first-level result from an untested skill", () => {
    expect(getRangeStates({ high: "A1", low: "A1" }).map(({ state }) => state)).toStrictEqual([
      "current",
      "ahead",
      "ahead",
      "ahead",
      "ahead",
      "ahead",
    ]);

    expect(getRangeStates().every(({ state }) => state === "ahead")).toBe(true);
  });
});

describe(getBandFill, () => {
  it("keeps a practice estimate distinct from a range, including half steps and C2", () => {
    expect(
      [2, 2.5, 5].map((score) => getBandFill({ band: Math.floor(score), score })),
    ).toStrictEqual([0.5, 1, 1]);
  });
});
