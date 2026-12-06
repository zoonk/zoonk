import { describe, expect, it } from "vitest";
import { getBuddyEnergyState, getBuddyGlow, getNextBuddyStage } from "./buddy";

describe(getBuddyEnergyState, () => {
  it("never naps on a day the learner studied, so learning wakes it", () => {
    expect(getBuddyEnergyState(2, { studiedToday: true })).toBe("awake");
    expect(getBuddyEnergyState(85, { studiedToday: true })).toBe("glowing");
    expect(getBuddyEnergyState(2, { studiedToday: false })).toBe("napping");
  });

  it("is awake, without a glow, before the learner has any Energy", () => {
    expect(getBuddyEnergyState(null)).toBe("awake");
    expect(getBuddyEnergyState(null, { studiedToday: false })).toBe("awake");
    expect(getBuddyGlow(null)).toBe(0);
  });
});

describe(getNextBuddyStage, () => {
  it("names the next stage and the belt that brings it", () => {
    expect(getNextBuddyStage("white")).toStrictEqual({ belt: "orange", stage: "young" });
    expect(getNextBuddyStage("yellow")).toStrictEqual({ belt: "orange", stage: "young" });
    expect(getNextBuddyStage("green")).toStrictEqual({ belt: "blue", stage: "adult" });
  });

  it.each(["blue", "black"] as const)("is fully grown at %s belt", (belt) => {
    expect(getNextBuddyStage(belt)).toBeNull();
  });
});
