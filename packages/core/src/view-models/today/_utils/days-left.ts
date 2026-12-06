import { daysBetween } from "../../../plans/planner/plan-calendar";

/** From the session's learner-local day; null without a date or after it passed. */
export function getDaysLeft({
  localDate,
  targetDate,
}: {
  localDate: Date;
  targetDate: Date | null;
}): number | null {
  const days = targetDate ? daysBetween(localDate, targetDate) : -1;
  return days >= 0 ? days : null;
}
