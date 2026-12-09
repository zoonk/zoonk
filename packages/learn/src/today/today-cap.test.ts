import { type Allowance } from "@zoonk/core/entitlements/contract";
import { describe, expect, it } from "vitest";
import { getLessonHold } from "./today-cap";

const RETURNS_AT = new Date("2026-12-20T12:00:00Z");

function lessonsLeft(remaining: number): Allowance {
  return {
    activeGoals: { limit: 3, used: 1 },
    examPrep: { includesMockExams: false },
    generatedLessons: null,
    items: [
      {
        availableAt: remaining === 0 ? RETURNS_AT : null,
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

describe(getLessonHold, () => {
  it("holds a new lesson at the limit, with the moment one comes back", () => {
    expect(
      getLessonHold({ allowance: lessonsLeft(0), stop: { kind: "lesson", status: "todo" } }),
    ).toStrictEqual({
      limit: {
        availableAt: RETURNS_AT.toISOString(),
        limit: 20,
        period: "rolling30Days",
        resource: "lessonStart",
        tier: "free",
      },
      status: "limitReached",
    });
  });

  it.each([
    { left: 1, stop: { kind: "lesson", status: "todo" } as const },
    { left: 0, stop: { kind: "lesson", status: "active" } as const },
    { left: 0, stop: { kind: "practice", status: "todo" } as const },
    { left: 0, stop: { kind: "review", status: "todo" } as const },
  ])("leaves a $stop.status $stop.kind free to start with $left left", ({ left, stop }) => {
    expect(getLessonHold({ allowance: lessonsLeft(left), stop })).toBeNull();
  });
});
