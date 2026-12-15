import { MS_PER_DAY } from "@zoonk/utils/date";
import { getDateInTimeZone, getHourInTimeZone, getStartOfLocalDay } from "@zoonk/utils/time-zone";

export function getNextMidnight({
  localDate,
  timeZone,
}: {
  localDate: Date;
  timeZone: string;
}): Date {
  return getStartOfLocalDay({ localDate: new Date(localDate.getTime() + MS_PER_DAY), timeZone });
}

export function getLearnerLocalTime({ date, timeZone }: { date: Date; timeZone: string }) {
  const localDate = getDateInTimeZone({ date, timeZone });

  return { hour: getHourInTimeZone({ date, timeZone }), localDate, weekday: localDate.getUTCDay() };
}

/** Whole learner-local calendar days from one instant to another (negative when `to` is earlier). */
export function getLocalDaysBetween({
  from,
  timeZone,
  to,
}: {
  from: Date;
  timeZone: string;
  to: Date;
}): number {
  const fromDay = getDateInTimeZone({ date: from, timeZone }).getTime();
  const toDay = getDateInTimeZone({ date: to, timeZone }).getTime();

  return Math.round((toDay - fromDay) / MS_PER_DAY);
}

/**
 * Every zone's local date falls within a day of the same UTC date, so these `answeredAt` bounds hold
 * every answer on local dates from `from` until before `until`, and let the query use that index.
 */
export function getLocalDateInstants({ from, until }: { from: Date; until?: Date }) {
  return {
    gte: new Date(from.getTime() - MS_PER_DAY),
    ...(until && { lt: new Date(until.getTime() + MS_PER_DAY) }),
  };
}
