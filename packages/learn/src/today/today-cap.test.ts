import { type Allowance } from "@zoonk/core/entitlements/contract";
import { describe, expect, it } from "vitest";
import { type DayStep } from "../session/session-types";
import { getCappedPositions } from "./today-cap";

function step(
  position: number,
  kind: DayStep["kind"],
  status: DayStep["status"] = "pending",
): DayStep {
  return { estimatedMinutes: 5, extra: false, kind, position, status } as DayStep;
}

function lessonsLeft(remaining: number): Allowance {
  return {
    activeGoals: { limit: 3, used: 1 },
    examPrep: { includesMockExams: false },
    generatedLessons: null,
    items: [
      {
        availableAt: null,
        dailyLimit: null,
        fairUseDailyLimit: null,
        kind: "lessonStart",
        remaining,
        rollingLimit: 20,
        totalLimit: null,
        usedLast30Days: 20 - remaining,
        usedToday: 0,
        usedTotal: 20 - remaining,
      },
    ],
    resets: { day: new Date("2026-12-02T03:00:00Z") },
    tier: "free",
  };
}

describe(getCappedPositions, () => {
  const blocks = [
    step(0, "learn", "completed"),
    step(1, "review"),
    step(2, "learn"),
    step(3, "learn"),
  ];

  it("caps nothing while lessons are left", () => {
    expect(
      getCappedPositions({ allowance: lessonsLeft(2), session: { blocks, nextPosition: 1 } }),
    ).toStrictEqual(new Set());
  });

  it("caps the new lessons at the limit and leaves the rest to start", () => {
    expect(
      getCappedPositions({ allowance: lessonsLeft(0), session: { blocks, nextPosition: 1 } }),
    ).toStrictEqual(new Set([2, 3]));
  });

  it("caps the next lesson too when nothing else is left", () => {
    const onlyLessons = [step(0, "review", "completed"), step(1, "learn"), step(2, "learn")];

    expect(
      getCappedPositions({
        allowance: lessonsLeft(0),
        session: { blocks: onlyLessons, nextPosition: 1 },
      }),
    ).toStrictEqual(new Set([1, 2]));
  });
});
