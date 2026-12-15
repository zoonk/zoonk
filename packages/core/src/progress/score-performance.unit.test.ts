import { describe, expect, it } from "vitest";
import {
  MIN_PATTERN_ANSWERS,
  getPatternVerdict,
  getScoreSpread,
  getStrongestScorePerformance,
} from "./score-performance";

describe(getStrongestScorePerformance, () => {
  it("ranks by score before answer volume", () => {
    const highVolume = {
      correctAnswers: 99,
      incorrectAnswers: 1,
      key: "high-volume",
      score: 99,
      totalAnswers: 100,
    };

    const perfect = {
      correctAnswers: 10,
      incorrectAnswers: 0,
      key: "perfect",
      score: 100,
      totalAnswers: 10,
    };

    expect(getStrongestScorePerformance([highVolume, perfect])).toStrictEqual(perfect);
  });

  it("leaves out groups with fewer answers than the minimum", () => {
    const lucky = {
      correctAnswers: 1,
      incorrectAnswers: 0,
      key: "lucky",
      score: 100,
      totalAnswers: 1,
    };

    const steady = {
      correctAnswers: 7,
      incorrectAnswers: 3,
      key: "steady",
      score: 70,
      totalAnswers: MIN_PATTERN_ANSWERS,
    };

    expect(getStrongestScorePerformance([lucky, steady])).toStrictEqual(steady);
  });
});

function group({
  score,
  totalAnswers = MIN_PATTERN_ANSWERS,
}: {
  score: number;
  totalAnswers?: number;
}) {
  const correctAnswers = Math.round((score / 100) * totalAnswers);

  return { correctAnswers, incorrectAnswers: totalAnswers - correctAnswers, score, totalAnswers };
}

describe(getPatternVerdict, () => {
  it("names the best group when it stands out from the others that count", () => {
    const best = group({ score: 90 });
    const patterns = [group({ score: 70 }), best, group({ score: 60 })];

    expect(getPatternVerdict({ patterns, strongest: best })).toStrictEqual({
      best: [best],
      kind: "best",
    });
  });

  it("shares the lead at the displayed percent, regardless of volume, but excludes too few answers", () => {
    const tuesday = group({ score: (17 / 23) * 100, totalAnswers: 23 });
    const saturday = { ...tuesday };
    const sunday = group({ score: 74, totalAnswers: 50 });
    const lucky = group({ score: 100, totalAnswers: 7 });
    const patterns = [tuesday, saturday, sunday, group({ score: 68, totalAnswers: 25 }), lucky];

    expect(getPatternVerdict({ patterns, strongest: sunday })).toStrictEqual({
      best: [tuesday, saturday, sunday],
      kind: "best",
    });
  });

  it("calls groups a few points apart even, with how close they are", () => {
    const best = group({ score: 73 });
    const patterns = [group({ score: 69.4 }), best, group({ score: 71 })];

    expect(getPatternVerdict({ patterns, strongest: best })).toStrictEqual({
      kind: "even",
      points: 4,
    });
  });

  it("names none while fewer than two groups have enough answers to compare", () => {
    const only = group({ score: 80 });
    const lucky = group({ score: 100, totalAnswers: 1 });

    expect(getPatternVerdict({ patterns: [only, lucky], strongest: only })).toStrictEqual({
      kind: "notEnough",
    });

    expect(getPatternVerdict({ patterns: [lucky], strongest: null })).toStrictEqual({
      kind: "notEnough",
    });
  });
});

describe(getScoreSpread, () => {
  it("spans the lowest and highest score of the groups that count", () => {
    const rows = [
      group({ score: 60 }),
      group({ score: 100, totalAnswers: 1 }),
      group({ score: 85 }),
    ];

    expect(getScoreSpread(rows)).toStrictEqual({ high: 85, low: 60 });
  });
});
