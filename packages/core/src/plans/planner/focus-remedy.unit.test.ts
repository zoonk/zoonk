import { describe, expect, it } from "vitest";
import { findFocusRemedy } from "./focus-remedy";
import { fromIsoDate } from "./plan-calendar";

const target = { name: "Capstone", skillIds: new Set(["capstone"]) };

function planWith(minutes: number) {
  return {
    items:
      minutes > 0
        ? [{ kind: "lesson" as const, minutes, skillId: "capstone", status: "todo" as const }]
        : [],
  };
}

describe(findFocusRemedy, () => {
  it("names the least daily time that fits, though a longer one may fit less", () => {
    const fitting = new Set([60, 65, 95, 240]);

    const remedy = findFocusRemedy({
      builtAt: (minutes) => planWith(fitting.has(minutes) ? 10 : 0),
      builtBy: null,
      dailyMinutes: 30,
      end: null,
      targetDate: fromIsoDate("2026-10-05"),
      targets: [target],
    });

    expect(remedy).toStrictEqual({ minutes: 60 });
  });

  it("names a daily time that fits though the most we suggest doesn't", () => {
    const remedy = findFocusRemedy({
      builtAt: (minutes) => planWith(minutes === 140 ? 10 : 0),
      builtBy: () => planWith(10),
      dailyMinutes: 60,
      end: null,
      targetDate: fromIsoDate("2026-10-05"),
      targets: [target],
    });

    expect(remedy).toStrictEqual({ minutes: 140 });
  });

  it("names the earliest later end date when no daily time up to 4 hours fits", () => {
    const remedy = findFocusRemedy({
      builtAt: () => planWith(0),
      builtBy: (date) => planWith(date >= fromIsoDate("2026-10-20") ? 10 : 0),
      dailyMinutes: 30,
      end: fromIsoDate("2026-12-01"),
      targetDate: fromIsoDate("2026-10-05"),
      targets: [target],
    });

    expect(remedy).toStrictEqual({ date: "2026-10-20" });
  });

  it("names nothing for an exam, whose date isn't the learner's to move", () => {
    const remedy = findFocusRemedy({
      builtAt: () => planWith(0),
      builtBy: null,
      dailyMinutes: 30,
      end: null,
      targetDate: fromIsoDate("2026-10-05"),
      targets: [target],
    });

    expect(remedy).toBeNull();
  });
});
