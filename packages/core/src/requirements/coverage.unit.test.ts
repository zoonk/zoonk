import { describe, expect, it } from "vitest";
import { getLawCoverage } from "./coverage";

describe(getLawCoverage, () => {
  it.each([
    ["ES", "ownLaws"],
    ["US", "ownLaws"],
    ["GB", "ownLaws"],
    // Only what the Union asks: the Dutch and the Swedish laws on top of it weren't read.
    ["NL", "unionOnly"],
    ["SE", "unionOnly"],
    ["MX", "none"],
  ])("says what the list for %s holds", (country, coverage) => {
    expect(getLawCoverage({ country })).toBe(coverage);
  });
});
