import { DAYS_PER_WEEK, MS_PER_DAY, parseLocalDate } from "@zoonk/utils/date";

const ISO_DATE_LENGTH = 10;
const SUNDAY = 0;

/** Dates are UTC-midnight labels of learner-local days, as `@db.Date` columns store them. */
export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * MS_PER_DAY);
}

export function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / MS_PER_DAY);
}

const MAX_CACHED_ISO_DATES = 4096;
const isoDateByTime = new Map<number, string>();

export function toIsoDate(date: Date): string {
  const time = date.getTime();
  const cached = isoDateByTime.get(time);

  if (cached !== undefined) {
    return cached;
  }

  const isoDate = date.toISOString().slice(0, ISO_DATE_LENGTH);

  if (isoDateByTime.size >= MAX_CACHED_ISO_DATES) {
    isoDateByTime.clear();
  }

  isoDateByTime.set(time, isoDate);
  return isoDate;
}

export function fromIsoDate(value: string): Date {
  return parseLocalDate(value);
}

/** Weeks run Monday to Sunday, as the week view shows. */
export function getEndOfWeek(date: Date): Date {
  const weekday = date.getUTCDay();
  return addDays(date, weekday === SUNDAY ? 0 : DAYS_PER_WEEK - weekday);
}

export function getStartOfWeek(date: Date): Date {
  return addDays(getEndOfWeek(date), 1 - DAYS_PER_WEEK);
}
