import { addDays, daysBetween } from "../../work/_utils/days";
import { BEFORE_DAY_ONE } from "../path-contract";

const DAYS_IN_WEEK = 7;

/** The days of a week somebody works, 1 for Monday to 7 for Sunday. Never empty. */
export type WorkingDays = readonly number[];

function isWorkingDay(day: Date, days: WorkingDays): boolean {
  return days.includes(day.getUTCDay() || DAYS_IN_WEEK);
}

function step(day: Date, { by, days }: { by: -1 | 1; days: WorkingDays }): Date {
  const next = addDays(day, by);
  return isWorkingDay(next, days) ? next : step(next, { by, days });
}

/** So many working days after a day, or before it. 0 is the day itself. */
export function addWorkingDays(day: Date, count: number, days: WorkingDays): Date {
  const by = count < 0 ? -1 : 1;

  return Array.from({ length: Math.abs(count) }).reduce<Date>(
    (reached) => step(reached, { by, days }),
    day,
  );
}

/** How many days somebody works from one day until another, which isn't counted. */
export function countWorkingDays({
  days,
  from,
  to,
}: {
  days: WorkingDays;
  from: Date;
  to: Date;
}): number {
  return Array.from({ length: Math.max(0, daysBetween(from, to)) }, (_, index) =>
    addDays(from, index),
  ).filter((day) => isWorkingDay(day, days)).length;
}

/** The day a row falls on for somebody who starts on `start`, which may not be a day they work. */
export function toDate(day: number, { days, start }: { days: WorkingDays; start: Date }): Date {
  const first = isWorkingDay(start, days) ? start : step(start, { by: 1, days });
  return addWorkingDays(first, day === BEFORE_DAY_ONE ? -1 : day - 1, days);
}

/** Whoever missed a day of work gets it back: what was for that day on moves by as many. */
export function moveByAway(
  day: Date,
  { awayFrom, back, days }: { awayFrom: Date; back: Date; days: WorkingDays },
): Date {
  return day < awayFrom
    ? day
    : addWorkingDays(day, countWorkingDays({ days, from: awayFrom, to: back }), days);
}
