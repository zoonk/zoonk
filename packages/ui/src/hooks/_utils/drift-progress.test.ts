import { describe, expect, it } from "vitest";
import { getDriftedProgress } from "./drift-progress";

describe(getDriftedProgress, () => {
  it("never shows a full bar before the work is done", () => {
    expect(
      getDriftedProgress({ base: 90, elapsedMs: 600_000, estimatedMs: 5000, target: 100 }),
    ).toBeLessThan(100);
  });

  it("holds still when the bar is already past the phase's end", () => {
    expect(getDriftedProgress({ base: 70, elapsedMs: 5000, estimatedMs: 5000, target: 60 })).toBe(
      70,
    );
  });
});
