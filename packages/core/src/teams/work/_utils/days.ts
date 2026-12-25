import { DAYS_PER_WEEK } from "@zoonk/utils/date";

export function toWeekday(day: Date): number {
  return day.getUTCDay() || DAYS_PER_WEEK;
}

export function isWorkingDay(day: Date, days: readonly number[]): boolean {
  return days.includes(toWeekday(day));
}
