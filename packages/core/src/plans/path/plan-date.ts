import { DAYS_PER_WEEK, MS_PER_DAY, parseLocalDate } from "@zoonk/utils/date";

const ISO_DATE_LENGTH = 10;

/** Dates are UTC-midnight labels of learner-local days, as `@db.Date` columns store them. */
export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * MS_PER_DAY);
}

export function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / MS_PER_DAY);
}

export function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, ISO_DATE_LENGTH);
}

export function fromIsoDate(value: string): Date {
  return parseLocalDate(value);
}

/** Weeks run Monday to Sunday, as the week view shows. */
export function getStartOfWeek(date: Date): Date {
  return addDays(date, -((date.getUTCDay() + DAYS_PER_WEEK - 1) % DAYS_PER_WEEK));
}
