import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { getAnswerTimeZone } from "../../../learner/_utils/owned-goal";
import { type ActivitySignals, buildActivitySignals } from "./activity-signals";
import { loadInsightBlock } from "./insight-block";
import { loadRecentActivity } from "./load-recent-activity";

const MIN_ANSWERS = 12;
const MIN_DAYS = 2;

export type GoalActivity = {
  goal: Goal;
  localDate: Date;
  signals: ActivitySignals;
  timeZone: string;
};

export function hasEnoughActivity(signals: ActivitySignals, itemId?: string): boolean {
  return (
    signals.answerCount >= MIN_ANSWERS && (itemId !== undefined || signals.dayCount >= MIN_DAYS)
  );
}

export async function loadGoalActivity({
  goalId,
  now,
  itemId,
  timeZone,
  userId,
}: {
  goalId: string;
  now: Date;
  itemId?: string;
  timeZone?: string | null;
  userId: string;
}): Promise<GoalActivity | null> {
  const goal = await prisma.goal.findFirst({ where: { id: goalId, userId } });

  if (!goal) {
    return null;
  }

  const zone = getAnswerTimeZone({ goal, timeZone });
  const block = itemId ? await loadInsightBlock({ goalId, itemId, userId }) : null;

  if (itemId && !block) {
    return null;
  }

  const finishedAt = block?.finishedAt ?? now;
  const activity = await loadRecentActivity({ block, goal, now: finishedAt, timeZone: zone });
  const signals = buildActivitySignals(activity);

  return {
    goal,
    localDate: getDateInTimeZone({ date: finishedAt, timeZone: zone }),
    signals,
    timeZone: zone,
  };
}
