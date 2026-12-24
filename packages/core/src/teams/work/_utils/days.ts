import { MS_PER_DAY } from "@zoonk/utils/date";

/** Days are UTC midnights, the way the database's date columns read. */
export function addDays(day: Date, days: number): Date {
  return new Date(day.getTime() + days * MS_PER_DAY);
}

export function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / MS_PER_DAY);
}

/** The same day some months later, or that month's last when it's shorter. */
export function addMonths(day: Date, months: number): Date {
  const month = day.getUTCMonth() + months;
  const moved = new Date(Date.UTC(day.getUTCFullYear(), month, day.getUTCDate()));
  const lastOfMonth = new Date(Date.UTC(day.getUTCFullYear(), month + 1, 0));
  return moved > lastOfMonth ? lastOfMonth : moved;
}

export function earliest(...days: readonly Date[]): Date {
  return new Date(Math.min(...days.map((day) => day.getTime())));
}

export function latest(...days: readonly Date[]): Date {
  return new Date(Math.max(...days.map((day) => day.getTime())));
}
