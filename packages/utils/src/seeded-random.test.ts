import { describe, expect, it } from "vitest";
import { seededRandom } from "./seeded-random";

function draws(count: number, draw: () => number): number[] {
  return Array.from({ length: count }, draw);
}

describe(seededRandom, () => {
  it("repeats the same numbers for the same seed, between 0 and 1", () => {
    const first = draws(50, seededRandom(42));

    expect(draws(50, seededRandom(42))).toStrictEqual(first);
    expect(draws(50, seededRandom(43))).not.toStrictEqual(first);
    expect(Math.min(...first)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...first)).toBeLessThan(1);
  });
});
