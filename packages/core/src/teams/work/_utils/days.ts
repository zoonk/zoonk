import { DAYS_PER_WEEK, MS_PER_DAY } from "@zoonk/utils/date";

export const MONTHS_PER_YEAR = 12;

/** Days are UTC midnights, the way the database's date columns read. */
export function addDays(day: Date, days: number): Date {
  return new Date(day.getTime() + days * MS_PER_DAY);
}

export function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / MS_PER_DAY);
}

export function toWeekday(day: Date): number {
  return day.getUTCDay() || DAYS_PER_WEEK;
}

export function isWorkingDay(day: Date, days: readonly number[]): boolean {
  return days.includes(toWeekday(day));
}

export function addMonths(day: Date, months: number): Date {
  const month = day.getUTCMonth() + months;
  const moved = new Date(Date.UTC(day.getUTCFullYear(), month, day.getUTCDate()));
  const lastOfMonth = new Date(Date.UTC(day.getUTCFullYear(), month + 1, 0));
  return moved > lastOfMonth ? lastOfMonth : moved;
}

/** The number that `addMonths` takes from one to the other. */
export function monthsBetween(from: Date, to: Date): number {
  return (
    (to.getUTCFullYear() - from.getUTCFullYear()) * MONTHS_PER_YEAR +
    to.getUTCMonth() -
    from.getUTCMonth()
  );
}

export function earliest(...days: readonly Date[]): Date {
  return new Date(Math.min(...days.map((day) => day.getTime())));
}

export function latest(...days: readonly Date[]): Date {
  return new Date(Math.max(...days.map((day) => day.getTime())));
}
