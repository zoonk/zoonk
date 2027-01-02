import { describe, expect, it } from "vitest";
import { getWeekStart, pickGoal, toShare } from "./goal-rules";

describe(getWeekStart, () => {
  it.each([
    ["Monday to Friday", [1, 2, 3, 4, 5], "2026-09-20", "2026-09-14"],
    ["Saturday too", [1, 2, 3, 4, 5, 6], "2026-09-16", "2026-09-14"],
    ["Sunday to Thursday", [0, 1, 2, 3, 4], "2026-09-19", "2026-09-13"],
    ["Saturday to Wednesday", [0, 1, 2, 3, 6], "2026-09-18", "2026-09-12"],
  ])("starts after the weekend of a school that has class %s", (_, week, day, start) => {
    expect(getWeekStart({ day, week })).toBe(start);
  });
});

describe(pickGoal, () => {
  it("is under what the class usually does, so most weeks get there", () => {
    expect(pickGoal({ before: [300, 280, 0, 310], students: 30 })).toBe(240);
  });

  it("isn't pulled up by one great week", () => {
    expect(pickGoal({ before: [100, 900], students: 30 })).toBe(80);
  });

  it("starts small for a class with no week behind it", () => {
    expect(pickGoal({ before: [0, 0], students: 30 })).toBe(120);
  });
});

describe(toShare, () => {
  it("is full only once they got there, and never past it", () => {
    expect(toShare({ count: 99, goal: 100 })).toBe(0.95);
    expect(toShare({ count: 100, goal: 100 })).toBe(1);
    expect(toShare({ count: 170, goal: 100 })).toBe(1);
  });
});
