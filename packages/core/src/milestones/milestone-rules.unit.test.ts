import { describe, expect, it } from "vitest";
import { getCrossedMilestones, getEarnedGlasses } from "./milestone-rules";

const counts = {
  bigChallenges: 0,
  bossesWon: 1,
  capsulesOpened: 38,
  daysStudied: 7,
  finalBossesWon: 0,
};

describe(getEarnedGlasses, () => {
  it("awards glasses by fixed milestones, never at random", () => {
    expect(getEarnedGlasses(counts)).toStrictEqual([
      { key: "star", kind: "glasses" },
      { key: "catEye", kind: "glasses" },
    ]);
  });
});

describe(getCrossedMilestones, () => {
  it("celebrates a new belt and the buddy growing only when crossed now", () => {
    expect(getCrossedMilestones({ after: 7600, before: 7400 })).toStrictEqual([
      { key: "orange", kind: "belt" },
      { key: "young", kind: "buddyStage" },
    ]);

    expect(getCrossedMilestones({ after: 2600, before: 2400 })).toStrictEqual([
      { key: "yellow", kind: "belt" },
    ]);

    expect(getCrossedMilestones({ after: 7600, before: 7500 })).toStrictEqual([]);

    expect(getCrossedMilestones({ after: 767_500, before: 767_499 })).toStrictEqual([
      { key: "red", kind: "belt" },
    ]);
  });
});
