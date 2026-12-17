import { describe, expect, it } from "vitest";
import { BRAIN_POWER_BONUS } from "../sessions/brain-power";
import { getCheckpointReward } from "./checkpoint-reward";

describe(getCheckpointReward, () => {
  it("promises the Star glasses and a badge for the first fight won", () => {
    expect(getCheckpointReward({ kind: "boss", owned: ["round"] })).toStrictEqual({
      badge: true,
      brainPower: BRAIN_POWER_BONUS.stageFight,
      glasses: "star",
    });
  });

  it("promises no glasses once the Star glasses were earned", () => {
    expect(getCheckpointReward({ kind: "boss", owned: ["round", "star"] })).toMatchObject({
      badge: true,
      glasses: null,
    });
  });

  it("puts the Monocle on the last stage's fight until it's won", () => {
    expect(getCheckpointReward({ kind: "finalBoss", owned: ["round", "star"] })).toStrictEqual({
      badge: true,
      brainPower: BRAIN_POWER_BONUS.stageFight,
      glasses: "monocle",
    });
  });

  it("offers no glasses for a call", () => {
    expect(getCheckpointReward({ kind: "weekly", owned: ["round"] })).toMatchObject({
      glasses: null,
    });
  });
});
