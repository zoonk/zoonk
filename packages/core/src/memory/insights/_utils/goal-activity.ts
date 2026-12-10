import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { getAnswerTimeZone } from "../../../learner/_utils/owned-goal";
import { type ActivitySignals, buildActivitySignals } from "./activity-signals";
import { loadInsightSet } from "./insight-set";
import { loadRecentActivity } from "./load-recent-activity";
import { type PrerequisiteGap, loadPrerequisiteGaps } from "./prerequisite-gaps";

const MIN_ANSWERS = 12;
const MIN_DAYS = 2;

export type GoalActivity = {
  goal: Goal;
  localDate: Date;
  signals: ActivitySignals;
  gaps: PrerequisiteGap[];
  timeZone: string;
};

export function hasEnoughActivity(signals: ActivitySignals, setId?: string): boolean {
  return (
    signals.answerCount >= MIN_ANSWERS && (setId !== undefined || signals.dayCount >= MIN_DAYS)
  );
}

export async function loadGoalActivity({
  goalId,
  now,
  setId,
  timeZone,
  userId,
}: {
  goalId: string;
  now: Date;
  setId?: string;
  timeZone?: string | null;
  userId: string;
}): Promise<GoalActivity | null> {
  const goal = await prisma.goal.findFirst({ where: { id: goalId, userId } });

  if (!goal) {
    return null;
  }

  const zone = getAnswerTimeZone({ goal, timeZone });
  const set = setId ? await loadInsightSet({ goalId, setId, userId }) : null;

  if (setId && !set) {
    return null;
  }

  const finishedAt = set?.finishedAt ?? now;
  const activity = await loadRecentActivity({ goal, now: finishedAt, set, timeZone: zone });
  const signals = buildActivitySignals(activity);

  const gaps = await loadPrerequisiteGaps({
    goal,
    goalSkills: activity.skills,
    weakSkills: signals.weakSkills,
  });

  return {
    gaps,
    goal,
    localDate: getDateInTimeZone({ date: finishedAt, timeZone: zone }),
    signals,
    timeZone: zone,
  };
}
