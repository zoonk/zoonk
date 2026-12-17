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
};

const AVIATOR_WINS = 5;

function getFightGlasses({
  owned,
  kind,
  wins,
}: {
  owned: readonly BuddyGlasses[];
  kind: CheckpointKind;
  wins: number;
}): CheckpointReward["glasses"] {
  if (!owned.includes("star")) {
    return "star";
  }

  if (kind === "finalBoss" && !owned.includes("monocle")) {
    return "monocle";
  }

  return wins + 1 >= AVIATOR_WINS && !owned.includes("aviator") ? "aviator" : null;
}

export function getCheckpointReward({
  owned,
  kind,
  weeklyActivity,
  wins = 0,
}: {
  owned: readonly BuddyGlasses[];
  kind: CheckpointKind;
  weeklyActivity?: WeeklyActivity;
  wins?: number;
}): CheckpointReward {
  if (kind === "weekly") {
    return {
      badge: weeklyActivity === "trickster",
      brainPower: weeklyActivity === "conversation" ? 0 : BRAIN_POWER_BONUS.weeklyChallenge,
      glasses: null,
    };
  }

  return {
    badge: true,
    brainPower: BRAIN_POWER_BONUS.stageFight,
    glasses: getFightGlasses({ kind, owned, wins }),
  };
}
