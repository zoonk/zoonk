import { describe, expect, it } from "vitest";
import { applyDrillRules } from "./drill-answer";

const TRAP = "Adds the discount to the price";

const TRAP_DRILL = { kind: "spotTheTrap" } as const;

describe(applyDrillRules, () => {
  it("never assigns a trap to an unknown answer", () => {
    expect(
      applyDrillRules({ dontKnow: true, drill: TRAP_DRILL, isCorrect: false, misconception: TRAP }),
    ).toMatchObject({ isCorrect: false, trap: null });
  });

  it("names the trap the learner fell for", () => {
    expect(
      applyDrillRules({ drill: TRAP_DRILL, isCorrect: false, misconception: "Picked the discount" })
        .trap,
    ).toBe("Picked the discount");
  });

  it("does not assign a trap to a correct answer even if grading carries a misconception", () => {
    expect(
      applyDrillRules({ drill: TRAP_DRILL, isCorrect: true, misconception: TRAP }).trap,
    ).toBeNull();
  });
});
