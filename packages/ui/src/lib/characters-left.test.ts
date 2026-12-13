import { describe, expect, it } from "vitest";
import { charactersLeftNearLimit } from "./characters-left";

describe(charactersLeftNearLimit, () => {
  it.each([
    { length: 95, limit: 120, shown: null },
    { length: 96, limit: 120, shown: 24 },
    { length: 120, limit: 120, shown: 0 },
    { length: 1899, limit: 2000, shown: null },
    { length: 1900, limit: 2000, shown: 100 },
    { length: 24, limit: 30, shown: 6 },
    { length: 23, limit: 30, shown: null },
  ])("shows $shown left at $length of $limit", ({ length, limit, shown }) => {
    expect(charactersLeftNearLimit({ length, limit })).toBe(shown);
  });

  it("counts a value stored over the limit as none left", () => {
    expect(charactersLeftNearLimit({ length: 130, limit: 120 })).toBe(0);
  });
});
