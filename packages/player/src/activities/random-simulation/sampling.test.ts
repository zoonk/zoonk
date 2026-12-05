import { describe, expect, it } from "vitest";
import { middleRange, simulateSamples } from "./sampling";

const town = { kind: "proportion", proportion: 0.52 } as const;
const heights = { kind: "mean", mean: 170, sd: 10 } as const;

function width([low, high]: readonly [number, number]): number {
  return high - low;
}

function average(values: readonly number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function spread(size: number): number {
  return width(middleRange(simulateSamples({ population: heights, runs: 1000, seed: 4, size })));
}

describe(simulateSamples, () => {
  it("replays the same runs for the same seed", () => {
    const first = simulateSamples({ population: town, runs: 50, seed: 9, size: 100 });

    expect(simulateSamples({ population: town, runs: 50, seed: 9, size: 100 })).toStrictEqual(
      first,
    );

    expect(simulateSamples({ population: town, runs: 50, seed: 10, size: 100 })).not.toStrictEqual(
      first,
    );
  });

  it("gives shares between 0 and 1 around the truth, exact or approximated", () => {
    const small = simulateSamples({ population: town, runs: 400, seed: 1, size: 100 });
    const huge = simulateSamples({ population: town, runs: 400, seed: 1, size: 100_000 });

    expect(Math.min(...small, ...huge)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...small, ...huge)).toBeLessThanOrEqual(1);
    expect(average(small)).toBeCloseTo(0.52, 1);
    expect(average(huge)).toBeCloseTo(0.52, 2);
  });

  it("halves the spread when samples are four times bigger", () => {
    const ratio = spread(400) / spread(100);

    expect(ratio).toBeGreaterThan(0.4);
    expect(ratio).toBeLessThan(0.6);
  });
});
