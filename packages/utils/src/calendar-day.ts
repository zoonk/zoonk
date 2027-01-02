import { DAYS_PER_WEEK, MS_PER_DAY } from "./date";
import { getDateInTimeZone } from "./time-zone";

export const MONTHS_PER_YEAR = 12;

/** Days are UTC midnights, as `@db.Date` columns store them. */
export function toIsoDay(day: Date): string {
  return day.toISOString().slice(0, "YYYY-MM-DD".length);
}

export function addDays(day: Date, days: number): Date {
  return new Date(day.getTime() + days * MS_PER_DAY);
}

export function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / MS_PER_DAY);
}

export function earliest(...days: readonly Date[]): Date {
  return new Date(Math.min(...days.map(Number)));
}

export function latest(...days: readonly Date[]): Date {
  return new Date(Math.max(...days.map(Number)));
}

/** Jan 31 and one month is the last day of February. A moment keeps its time of day. */
export function addMonths(from: Date, months: number): Date {
  const lastOfMonth = Date.UTC(from.getUTCFullYear(), from.getUTCMonth() + months + 1, 0);
  const day = Math.min(from.getUTCDate(), new Date(lastOfMonth).getUTCDate());

  const moved = new Date(from);
  moved.setUTCMonth(from.getUTCMonth() + months, day);
  return moved;
}

/** The number that `addMonths` takes from one to the other. */
export function monthsBetween(from: Date, to: Date): number {
  return (
    (to.getUTCFullYear() - from.getUTCFullYear()) * MONTHS_PER_YEAR +
    to.getUTCMonth() -
    from.getUTCMonth()
  );
}

/** How many whole months after `from` this day is. Both are UTC midnights. */
export function countWholeMonths(from: Date, day: Date): number {
  const months = monthsBetween(from, day);
  return addMonths(from, months) > day ? months - 1 : months;
}

export function getIsoDay({ now, timeZone }: { now: Date; timeZone: string }): string {
  return toIsoDay(getDateInTimeZone({ date: now, timeZone }));
}

/** A day as a date column holds it. */
export function parseIsoDay(day: string): Date {
  return new Date(`${day}T00:00:00Z`);
}

/** Sunday is 0. */
export function getWeekday(day: string): number {
  return parseIsoDay(day).getUTCDay();
}

export function daysBetweenIsoDays({ from, to }: { from: string; to: string }): number {
  return daysBetween(parseIsoDay(from), parseIsoDay(to));
}

export function addIsoDays({ day, days }: { day: string; days: number }): string {
  return toIsoDay(addDays(parseIsoDay(day), days));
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
