import { describe, expect, it } from "vitest";
import { type MockPoints, reachedEveryMinimum } from "./mock-result-test-rows";

const tally = {
  asked: 100,
  earned: 65,
  max: 100,
  met: null,
  minimum: null,
  projected: null,
  short: null,
} satisfies Partial<MockPoints>;

function pointsWith(general: Partial<MockPoints["parts"][number]>): MockPoints {
  return {
    ...tally,
    parts: [
      { ...tally, asked: 40, earned: 15, max: 40, name: "General", qualifying: false, ...general },
      { ...tally, asked: 60, earned: 50, max: 60, name: "Specific", qualifying: false },
    ],
    unjudged: [],
  };
}

describe(reachedEveryMinimum, () => {
  const reached = pointsWith({ met: true, minimum: { unit: "points", value: 10 }, short: 0 });

  const written = (standing: "below" | "met" | "overlaps" | "unmeasured") => ({
    ...reached,
    written: [
      {
        max: 100,
        minimum: { unit: "points" as const, value: 50 },
        name: "Written test",
        range: { high: 70, low: 60 },
        standing,
        tasks: [],
      },
    ],
  });

  it("says every minimum was reached once the tests checked reach theirs", () => {
    expect(reachedEveryMinimum(reached)).toBe(true);
  });

  it.each(["met"] as const)("never says so beside a written minimum that is %s", (standing) => {
    expect(reachedEveryMinimum(written(standing))).toBe(false);
  });
});
