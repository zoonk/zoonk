import { describe, expect, it } from "vitest";
import { placedOrder, snapYear, yearsBetween } from "./timeline-scale";

describe(snapYear, () => {
  it("lands on a step from the start and stays on the axis", () => {
    expect(snapYear(-37, { end: 2000, start: -3000 })).toBe(-50);
    expect(snapYear(2400, { end: 2000, start: -3000 })).toBe(2000);
    expect(snapYear(1917.4, { end: 1920, start: 1910 })).toBe(1917);
  });
});

describe(yearsBetween, () => {
  it("skips the missing year 0", () => {
    expect(yearsBetween(-1, 1)).toBe(1);
    expect(yearsBetween(1969, -30)).toBe(1998);
    expect(yearsBetween(1914, 1918)).toBe(4);
  });
});

describe(placedOrder, () => {
  it("orders by year, then by when the learner placed them", () => {
    expect(
      placedOrder([
        { id: "moon", year: 1969 },
        { id: "cleo", year: -50 },
        { id: "pyramid", year: -50 },
      ]),
    ).toStrictEqual(["cleo", "pyramid", "moon"]);
  });
});
