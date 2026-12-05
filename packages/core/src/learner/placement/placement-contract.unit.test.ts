import { describe, expect, it } from "vitest";
import { getOwnLevel, isPlacementSkipped } from "./placement-contract";

function storedLevel(level: string) {
  return getOwnLevel({ goal: { details: { level } } });
}

describe(getOwnLevel, () => {
  it("prefers the request's level, then the one stored on the goal", () => {
    expect(getOwnLevel({ goal: { details: { level: "basic" } }, level: "advanced" })).toBe(
      "advanced",
    );

    expect(getOwnLevel({ goal: { details: { level: "intermediate" } } })).toBe("intermediate");
    expect(getOwnLevel({ goal: { details: {} } })).toBeNull();
  });

  it("reads a language's level test result on the same scale", () => {
    expect(
      ["A1", "A2+", "B1+", "B2", "C1", "intermediário"].map((level) => storedLevel(level)),
    ).toStrictEqual(["none", "basic", "intermediate", "intermediate", "advanced", null]);
  });
});

function skipped(backgroundPlacement?: unknown) {
  return isPlacementSkipped({ details: { backgroundPlacement, level: "none" } });
}

describe(isPlacementSkipped, () => {
  it("skips placement for a beginner unless their background covers the goal's basics", () => {
    expect(skipped()).toBe(true);
    expect(skipped({ covers: false, source: "a" })).toBe(true);
    expect(skipped({ covers: true })).toBe(true);
    expect(skipped({ covers: true, source: "a" })).toBe(false);
  });

  it("still skips placement the learner declined, whatever their background", () => {
    expect(
      isPlacementSkipped({
        details: {
          backgroundPlacement: { covers: true, source: "a" },
          level: "none",
          placementDeclined: true,
        },
      }),
    ).toBe(true);
  });
});
