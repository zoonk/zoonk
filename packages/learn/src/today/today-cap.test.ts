import { type Allowance } from "@zoonk/core/entitlements/contract";
import { type HeldStart } from "@zoonk/core/sessions/completion-queue-contract";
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

const lessonCap: HeldStart = {
  limit: {
    availableAt: null,
    limit: 20,
    period: "rolling30Days",
    resource: "lessonStart",
    tier: "free",
  },
  status: "limitReached",
};

describe(getCappedPositions, () => {
  const blocks = [
    step(0, "learn", "completed"),
    step(1, "review"),
    step(2, "learn"),
    step(3, "learn"),
  ];

  it("caps nothing while lessons are left", () => {
    expect(
      getCappedPositions({
        allowance: lessonsLeft(2),
        session: { blocks, held: null, nextPosition: 1 },
      }),
    ).toStrictEqual(new Set());
  });

  it("caps the new lessons at the limit and leaves the rest to start", () => {
    expect(
      getCappedPositions({
        allowance: lessonsLeft(0),
        session: { blocks, held: null, nextPosition: 1 },
      }),
    ).toStrictEqual(new Set([2, 3]));
  });

  it("caps the next lesson too when nothing else is left", () => {
    const onlyLessons = [step(0, "review", "completed"), step(1, "learn"), step(2, "learn")];

    expect(
      getCappedPositions({
        allowance: lessonsLeft(0),
        session: { blocks: onlyLessons, held: lessonCap, nextPosition: 1 },
      }),
    ).toStrictEqual(new Set([1, 2]));
  });

  it("caps the next lesson when the only other stop waits for it", () => {
    const lessonThenChallenge = [step(0, "learn"), step(1, "checkpoint")];

    expect(
      getCappedPositions({
        allowance: lessonsLeft(0),
        session: { blocks: lessonThenChallenge, held: lessonCap, nextPosition: 0 },
      }),
    ).toStrictEqual(new Set([0]));
  });

  it("leaves a lesson the learner already claimed free to start", () => {
    const claimedThenNew = [step(0, "learn"), step(1, "learn")];

    expect(
      getCappedPositions({
        allowance: lessonsLeft(0),
        session: { blocks: claimedThenNew, held: null, nextPosition: 0 },
      }),
    ).toStrictEqual(new Set([1]));
  });
});
