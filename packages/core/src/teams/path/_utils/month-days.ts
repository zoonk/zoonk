import { addDays, daysBetween } from "@zoonk/utils/calendar-day";
import { isWorkingDay } from "../../work/_utils/days";
import { BEFORE_DAY_ONE } from "../path-parts";

export type WorkingDays = readonly number[];

function step(day: Date, { by, days }: { by: -1 | 1; days: WorkingDays }): Date {
  const next = addDays(day, by);
  return isWorkingDay(next, days) ? next : step(next, { by, days });
}

export function addWorkingDays(day: Date, count: number, days: WorkingDays): Date {
  const by = count < 0 ? -1 : 1;

  return Array.from({ length: Math.abs(count) }).reduce<Date>(
    (reached) => step(reached, { by, days }),
    day,
  );
}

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

export function toDate(day: number, { days, start }: { days: WorkingDays; start: Date }): Date {
  const first = isWorkingDay(start, days) ? start : step(start, { by: 1, days });
  return addWorkingDays(first, day === BEFORE_DAY_ONE ? -1 : day - 1, days);
}

export function moveByAway(
  day: Date,
  { awayFrom, back, days }: { awayFrom: Date; back: Date; days: WorkingDays },
): Date {
  return day < awayFrom
    ? day
    : addWorkingDays(day, countWorkingDays({ days, from: awayFrom, to: back }), days);
}
