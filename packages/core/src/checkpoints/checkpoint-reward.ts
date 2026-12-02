import { type BuddyGlasses } from "@zoonk/db";
import { type MilestoneCounts } from "../milestones/milestone-rules";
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
  counts,
  kind,
}: {
  counts: MilestoneCounts;
  kind: CheckpointKind;
}): CheckpointReward["glasses"] {
  if (kind === "finalBoss" && counts.finalBossesWon === 0) {
    return "monocle";
  }

  return counts.bossesWon === 0 ? "star" : null;
}

export function getCheckpointReward({
  counts,
  kind,
  weeklyActivity,
}: {
  counts: MilestoneCounts;
  kind: CheckpointKind;
  weeklyActivity?: WeeklyActivity;
}): CheckpointReward {
  if (kind === "weekly") {
    return {
      badge: weeklyActivity === "trickster",
      brainPower: weeklyActivity === "conversation" ? 0 : BRAIN_POWER_BONUS.weeklyChallenge,
      glasses:
        weeklyActivity !== "trickster" &&
        weeklyActivity !== "conversation" &&
        counts.bigChallenges === 0
          ? "aviator"
          : null,
      phaseComplete: false,
    };
  }

  return {
    badge: true,
    brainPower: kind === "finalBoss" ? BRAIN_POWER_BONUS.finalBoss : BRAIN_POWER_BONUS.phaseBoss,
    glasses: getBossGlasses({ counts, kind }),
    phaseComplete: true,
  };
}
