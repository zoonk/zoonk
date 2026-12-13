import { type BuddyGlasses } from "@zoonk/db";
import {
  BRAIN_POWER_BONUS,
  type CheckpointKind,
  type WeeklyActivity,
} from "../sessions/brain-power";

export type CheckpointReward = {
  badge: boolean;
  brainPower: number;
  glasses: Exclude<BuddyGlasses, "round"> | null;
  phaseComplete: boolean;
};

function getBossGlasses({
  owned,
  kind,
}: {
  owned: readonly BuddyGlasses[];
  kind: CheckpointKind;
}): CheckpointReward["glasses"] {
  if (kind === "finalBoss" && !owned.includes("monocle")) {
    return "monocle";
  }

  return owned.includes("star") ? null : "star";
}

export function getCheckpointReward({
  owned,
  kind,
  mock = false,
  weeklyActivity,
}: {
  owned: readonly BuddyGlasses[];
  kind: CheckpointKind;
  mock?: boolean;
  weeklyActivity?: WeeklyActivity;
}): CheckpointReward {
  if (kind === "weekly") {
    return {
      badge: weeklyActivity === "trickster" && !mock,
      brainPower: weeklyActivity === "conversation" ? 0 : BRAIN_POWER_BONUS.weeklyChallenge,
      glasses:
        weeklyActivity === "trickster" && !mock && !owned.includes("aviator") ? "aviator" : null,
      phaseComplete: false,
    };
  }

  return {
    badge: true,
    brainPower: kind === "finalBoss" ? BRAIN_POWER_BONUS.finalBoss : BRAIN_POWER_BONUS.phaseBoss,
    glasses: getBossGlasses({ kind, owned }),
    phaseComplete: true,
  };
}
