import { describe, expect, it } from "vitest";
import { BRAIN_POWER_BONUS } from "../sessions/brain-power";
import { getCheckpointReward } from "./checkpoint-reward";

describe(getCheckpointReward, () => {
  it("promises the Star glasses and a badge for the first boss won", () => {
    expect(getCheckpointReward({ kind: "boss", owned: ["round"] })).toStrictEqual({
      badge: true,
      brainPower: BRAIN_POWER_BONUS.phaseBoss,
      glasses: "star",
      phaseComplete: true,
    });
  });

  it("promises no glasses once the Star glasses were earned", () => {
    expect(getCheckpointReward({ kind: "boss", owned: ["round", "star"] })).toMatchObject({
      badge: true,
      glasses: null,
    });
  });

  it("puts the Monocle on the final boss until it's won", () => {
    expect(getCheckpointReward({ kind: "finalBoss", owned: ["round", "star"] })).toStrictEqual({
      badge: true,
      brainPower: BRAIN_POWER_BONUS.finalBoss,
      glasses: "monocle",
      phaseComplete: true,
    });
  });

  it("offers the Aviator glasses for the first weekly Trickster fight", () => {
    expect(
      getCheckpointReward({ kind: "weekly", owned: ["round"], weeklyActivity: "trickster" }),
    ).toStrictEqual({
      badge: true,
      brainPower: BRAIN_POWER_BONUS.weeklyChallenge,
      glasses: "aviator",
      phaseComplete: false,
    });

    expect(
      getCheckpointReward({
        kind: "weekly",
        owned: ["round", "aviator"],
        weeklyActivity: "trickster",
      }),
    ).toMatchObject({ glasses: null });
  });

  it.each(["conversation"] as const)(
    "offers no Aviator glasses for weekly activity %s",
    (weeklyActivity) => {
      expect(
        getCheckpointReward({ kind: "weekly", owned: ["round"], weeklyActivity }),
      ).toMatchObject({ glasses: null });
    },
  );
});
