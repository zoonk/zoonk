import { describe, expect, it } from "vitest";
import { nextProgress } from "./run-progress";

describe(nextProgress, () => {
  it("offers help after repeated stalls but gives time for a new match or a fixed error", () => {
    const first = nextProgress({
      error: false,
      matches: [1],
      previous: { error: false, matches: [], stalled: 0 },
    });

    const repeated = nextProgress({ ...first, previous: first });
    const lost = nextProgress({ error: true, matches: [], previous: repeated });
    const fixed = nextProgress({ error: false, matches: [], previous: lost });
    const swapped = nextProgress({ error: false, matches: [2], previous: repeated });

    expect([first, repeated, lost, fixed, swapped].map((run) => run.stalled)).toStrictEqual([
      0, 1, 2, 0, 0,
    ]);
  });
});
