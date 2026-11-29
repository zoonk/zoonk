import { describe, expect, it } from "vitest";
import { findLateOutcome } from "./bounded-graph-checks";

describe(findLateOutcome, () => {
  it("finds a first phase with no skill that answers the goal whole", () => {
    expect(
      findLateOutcome([
        { outcome: false, phase: 1 },
        { outcome: true, phase: 2 },
      ]),
    ).toMatch(/first phase/u);

    expect(
      findLateOutcome([
        { outcome: true, phase: 1 },
        { outcome: true, phase: 2 },
      ]),
    ).toBeNull();

    expect(findLateOutcome([])).toBeNull();
  });
});
