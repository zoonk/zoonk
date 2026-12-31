import { describe, expect, it } from "vitest";
import { getWrittenPreparation, getWrittenShare } from "./written-preparation";

const NOW = new Date("2026-10-07T12:00:00Z");
const LAST_WEEK = new Date("2026-09-30T12:00:00Z");

const answer = (share: number, answeredAt = NOW) => ({ answeredAt, share });

const levels = (levelOf: readonly ("complete" | "missing" | "partial" | "strong")[]) => ({
  criteria: levelOf.map((level, index) => ({ id: `${index}`, level })),
  errorCount: 0,
  kind: "levels" as const,
});

describe(getWrittenPreparation, () => {
  it("is what the latest answers earn, and nothing on a question never tried", () => {
    const essay = { answers: [answer(0.8), answer(0.6), answer(0.4), answer(0)], points: 30 };

    expect(getWrittenPreparation({ asOf: NOW, tasks: [essay] })).toBeCloseTo(0.6);

    expect(
      getWrittenPreparation({ asOf: NOW, tasks: [essay, { answers: [], points: 70 }] }),
    ).toBeCloseTo(0.18);
  });

  it("knows only what was written by then", () => {
    const tasks = [{ answers: [answer(0.8), answer(0.2, LAST_WEEK)], points: 60 }];

    expect(getWrittenPreparation({ asOf: LAST_WEEK, tasks })).toBeCloseTo(0.2);
    expect(getWrittenPreparation({ asOf: NOW, tasks: [{ answers: [], points: 60 }] })).toBe(0);
    expect(getWrittenPreparation({ asOf: NOW, tasks: [] })).toBe(0);
  });
});

describe(getWrittenShare, () => {
  it("reads points at the low end of their range, and levels where the board's points are unknown", () => {
    const points = {
      ...levels(["strong"]),
      content: { high: 30, low: 24 },
      kind: "points" as const,
      max: 60,
      rows: [],
      total: { high: 42, low: 36 },
    };

    expect(getWrittenShare(points)).toBeCloseTo(0.6);

    expect(getWrittenShare(levels(["complete", "strong", "partial", "missing"]))).toBeCloseTo(0.5);
  });

  it("earns nothing for an answer the board would zero", () => {
    expect(getWrittenShare({ ...levels(["complete"]), zeroReason: "Off topic" })).toBe(0);
  });
});
