import { describe, expect, it } from "vitest";
import { moveYear, snapYear, yearTicks, yearsBetween } from "./timeline-scale";

describe(snapYear, () => {
  it("can reach the whole axis in either direction, skipping zero", () => {
    const axis = { end: 2000, start: -3000 };

    expect(snapYear({ axis, share: 0.59 })).toBe(-50);
    expect(snapYear({ axis, share: 1 })).toBe(2000);
    expect(moveYear({ axis, by: 1, year: -1 })).toBe(1);
    expect(moveYear({ axis, by: -1, year: 1 })).toBe(-1);
    expect(yearTicks(-1, 1)).toStrictEqual([-1, 1]);
  });
});

describe(yearsBetween, () => {
  it("skips the missing year 0", () => {
    expect(yearsBetween(-1, 1)).toBe(1);
    expect(yearsBetween(1969, -30)).toBe(1998);
    expect(yearsBetween(1914, 1918)).toBe(4);
  });
});
