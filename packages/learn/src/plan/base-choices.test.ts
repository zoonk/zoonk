import { describe, expect, it } from "vitest";
import { type PlanBase, chooseFor, countBaseLessons, getSharedChoice } from "./base-choices";

const core: PlanBase = {
  area: "Math",
  choice: "essential",
  choices: ["deep"],
  lessons: { deep: 6, essential: 2, quick: 1 },
  name: "Fractions",
  neededFor: [],
  skillId: "core",
  studied: true,
};

const open: PlanBase = {
  ...core,
  choices: ["essential", "quick", "skip", "deep"],
  lessons: { deep: 12, essential: 4, quick: 1 },
  name: "Ratios",
  skillId: "open",
  studied: false,
};

describe("a studied prerequisite with optional extra lessons", () => {
  it("counts only remaining lessons and drops unsaved extras when changing presets", () => {
    const items = [core, open];

    expect(countBaseLessons(items, (item) => item.choice)).toBe(4);
    expect(countBaseLessons(items, (item) => chooseFor(item, "deep"))).toBe(16);
    expect(countBaseLessons(items, (item) => chooseFor(item, "essential"))).toBe(4);
    expect(countBaseLessons(items, (item) => chooseFor(item, "quick"))).toBe(1);
    expect(countBaseLessons(items, (item) => chooseFor(item, "skip"))).toBe(0);
  });

  it("does not mark Every lesson selected when only the open topic has it", () => {
    expect(getSharedChoice([core, { ...open, choice: "deep" }], (item) => item.choice)).toBeNull();
  });
});
