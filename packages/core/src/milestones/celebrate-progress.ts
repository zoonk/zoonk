import "server-only";
import { type BuddyGlasses } from "@zoonk/db";
import { type ProgressChange } from "../sessions/_utils/session-progress";
import { type ProgressCelebration } from "../sessions/progress-celebration";
import { NOTHING_REACHED, getReached } from "../sessions/reached";
import { awardMilestones } from "./award-milestones";
import { loadResultMoments } from "./load-ceremony";
import { type BrainPowerReward } from "./milestone-reward";

type DaySettlement = { fullMealPaid: boolean; fullMealReward: BrainPowerReward | null };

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
  settleDay?: () => Promise<DaySettlement>;
  userId: string;
}): Promise<ProgressCelebration> {
  if (progress || brainPowerRewards.length > 0) {
    await awardMilestones({ brainPower: null, brainPowerRewards, userId });
  }

  const day = settleDay ? await settleDay() : null;
  const bonus = day?.fullMealPaid ? day.fullMealReward : null;
  const moments = await loadResultMoments(userId, preferredGlasses);

  const reached = progress
    ? getReached({
        brainPower: {
          after: Math.max(progress.brainPower.after, bonus?.after ?? 0),
          before: progress.brainPower.before,
        },
        energy: progress.energy,
      })
    : NOTHING_REACHED;

  return { ...moments, reached };
}
