import { CONTRIBUTION_CALENDAR_DAYS_PER_WEEK } from "@zoonk/utils/contribution-calendar";

/** The last `weeks` calendar weeks, the current one included, so every view starts on a week's first day. */
export function lastWeeks<Day>(days: Day[], weeks: number): Day[] {
  const currentWeekStart =
    Math.floor((days.length - 1) / CONTRIBUTION_CALENDAR_DAYS_PER_WEEK) *
    CONTRIBUTION_CALENDAR_DAYS_PER_WEEK;

  return days.slice(
    Math.max(0, currentWeekStart - (weeks - 1) * CONTRIBUTION_CALENDAR_DAYS_PER_WEEK),
  );
}
