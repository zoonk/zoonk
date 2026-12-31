import "server-only";
import { type z } from "zod";
import { getActivityDay } from "../../learner/_utils/activity-day";
import { readStudiedGoal } from "../../learner/facts/goal-next";
import { getOwnedGoal } from "../../learner/get-owned-goal";
import { toIsoDate } from "../../plans/path/plan-date";
import { readLearnerWeek } from "../../progress/_utils/learner-week";
import { type weekSchema } from "../goal-day-contract";

export type GoalWeek = z.infer<typeof weekSchema>;

/** The week of the signed-in learner's goal as Learn shows it; null when the goal isn't theirs. */
export async function getGoalWeek({
  goalId,
  timeZone,
}: {
  goalId: string;
  timeZone?: string;
}): Promise<GoalWeek | null> {
  "use cache: private";

  const owned = await getOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return null;
  }

  const { goal, now } = await readStudiedGoal(owned.goal, timeZone);

  return readLearnerWeek(
    goal.userId,
    goal.id,
    toIsoDate(getActivityDay({ finishedAt: now, goal })),
  );
}
