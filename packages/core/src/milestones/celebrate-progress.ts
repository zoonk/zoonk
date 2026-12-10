import "server-only";
import { type BuddyGlasses } from "@zoonk/db";
import { type ProgressChange } from "../sessions/_utils/session-progress";
import { type ProgressCelebration } from "../sessions/progress-celebration";
import { NOTHING_REACHED, getReached } from "../sessions/reached";
import { awardMilestones } from "./award-milestones";
import { loadResultMoments } from "./load-ceremony";
import { type BrainPowerReward } from "./milestone-reward";

/** Award earned belts before settling the day so a settlement failure cannot lose them; null progress reaches nothing. */
export async function celebrateProgress({
  progress,
  preferredGlasses,
  brainPowerRewards = progress ? [progress.brainPower] : [],
  settleDay,
  userId,
}: {
  progress: { brainPower: ProgressChange; energy: ProgressChange } | null;
  brainPowerRewards?: readonly BrainPowerReward[];
  preferredGlasses?: BuddyGlasses;
  settleDay?: () => Promise<void>;
  userId: string;
}): Promise<ProgressCelebration> {
  if (progress || brainPowerRewards.length > 0) {
    await awardMilestones({ brainPower: null, brainPowerRewards, userId });
  }

  await settleDay?.();

  return {
    ...(await loadResultMoments(userId, preferredGlasses)),
    reached: progress ? getReached(progress) : NOTHING_REACHED,
  };
}
