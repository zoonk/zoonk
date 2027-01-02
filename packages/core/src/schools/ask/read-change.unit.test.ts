import { describe, expect, it } from "vitest";
import { readChange } from "./read-change";

const toParts = (values: readonly (number | null)[]) =>
  values.map((value, index) => ({ before: null, key: String(index), name: null, value }));

const overTime = (...values: (number | null)[]) =>
  readChange({ isSeries: true, parts: toParts(values), point: "fell", pointKey: null });

const since = (...pairs: [before: number | null, value: number | null][]) =>
  readChange({
    isSeries: false,
    parts: pairs.map(([before, value], index) => ({
      before,
      key: String(index),
      name: null,
      value,
    })),
    point: "fell",
    pointKey: null,
  });

describe(readChange, () => {
  it("says from what to what, whichever way it went", () => {
    expect(overTime(0.94, 0.95, 0.91)).toStrictEqual({ before: 0.94, is: "fell", value: 0.91 });
    expect(overTime(0.91, 0.94)).toStrictEqual({ before: 0.91, is: "rose", value: 0.94 });
  });

  it("takes less than a point for the same, and a whole point for a change", () => {
    expect(overTime(0.924, 0.92, 0.916)).toStrictEqual({ high: 0.924, is: "stayed", low: 0.916 });
    expect(overTime(0.93, 0.92)).toMatchObject({ is: "fell" });
  });

  it("never says it stayed when it went away and came back", () => {
    expect(overTime(0.94, 0.88, 0.94)).toStrictEqual({ away: 0.88, is: "cameBack", value: 0.94 });
  });

  it("needs two to compare", () => {
    expect(overTime(0.94)).toStrictEqual({ is: "tooFew" });
    expect(overTime(0.94, null)).toStrictEqual({ is: "tooFew" });
    expect(since([null, 0.9])).toStrictEqual({ is: "tooFew" });
  });

  it("compares one number with what it was before", () => {
    expect(since([0.81, 0.78])).toStrictEqual({ before: 0.81, is: "fell", value: 0.78 });
  });

  it("counts how many went that way when nobody is pointed at", () => {
    expect(since([0.8, 0.7], [0.8, 0.7], [0.7, 0.9], [null, 0.8])).toStrictEqual({
      count: 2,
      is: "some",
      of: 3,
      way: "fell",
    });
  });
});
