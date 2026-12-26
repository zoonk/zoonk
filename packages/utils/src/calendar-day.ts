import { DAYS_PER_WEEK, MS_PER_DAY } from "./date";
import { getDateInTimeZone } from "./time-zone";

/** A day as a date column holds it. */
export function parseIsoDay(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

export function toIsoDay(date: Date): string {
  return date.toISOString().slice(0, "YYYY-MM-DD".length);
}

/** Sunday is 0. */
export function getWeekday(day: string): number {
  return parseIsoDay(day).getUTCDay();
}

export function getIsoDay({ now, timeZone }: { now: Date; timeZone: string }): string {
  return toIsoDay(getDateInTimeZone({ date: now, timeZone }));
}

export function daysBetweenIsoDays({ from, to }: { from: string; to: string }): number {
  return Math.round((parseIsoDay(to).getTime() - parseIsoDay(from).getTime()) / MS_PER_DAY);
}

export function addIsoDays({ day, days }: { day: string; days: number }): string {
  return toIsoDay(new Date(parseIsoDay(day).getTime() + days * MS_PER_DAY));
}

/** A date in another year carries its year: "Nov 14" a year ahead reads as today. */
export function isInAnotherYear({ isoDate, today }: { isoDate: string; today: string }): boolean {
  return isoDate.slice(0, "YYYY".length) !== today.slice(0, "YYYY".length);
}

/**
 * The order every week a learner sees is drawn in: Monday to Sunday, as the plan's week runs.
 * Weekdays keep their numbers, Sunday 0.
 */
export const WEEKDAYS_FROM_MONDAY: readonly number[] = Array.from(
  { length: DAYS_PER_WEEK },
  (_, index) => (index + 1) % DAYS_PER_WEEK,
);
