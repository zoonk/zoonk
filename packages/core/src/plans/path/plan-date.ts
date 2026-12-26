import { addDays, toIsoDay } from "@zoonk/utils/calendar-day";
import { DAYS_PER_WEEK, parseLocalDate } from "@zoonk/utils/date";

export function toIsoDate(date: Date): string {
  return toIsoDay(date);
}

export function fromIsoDate(value: string): Date {
  return parseLocalDate(value);
}

/** Weeks run Monday to Sunday, as the week view shows. */
export function getStartOfWeek(date: Date): Date {
  return addDays(date, -((date.getUTCDay() + DAYS_PER_WEEK - 1) % DAYS_PER_WEEK));
}
