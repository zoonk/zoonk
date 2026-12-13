import { type Goal } from "@zoonk/db";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { getAnswerTimeZone } from "./owned-goal";

/**
 * The learner-local date an activity belongs to: the one it was finished on, in its goal's zone,
 * whenever it started. An activity with no goal uses the learner's zone, which the caller passes.
 */
export function getActivityDay({
  finishedAt,
  goal,
  timeZone,
}: {
  finishedAt: Date;
  goal: Pick<Goal, "timezone"> | null;
  timeZone?: string | null;
}): Date {
  return getDateInTimeZone({ date: finishedAt, timeZone: getAnswerTimeZone({ goal, timeZone }) });
}
