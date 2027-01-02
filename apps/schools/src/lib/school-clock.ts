import { addIsoDays, getIsoDay, parseIsoDay } from "@zoonk/utils/calendar-day";
import {
  type DateFormat,
  formatIsoDate,
  formatNearDay,
  formatTimeOfDay,
  formatWeekdayName,
} from "@zoonk/utils/date-format";
import { getTimeZoneOffsetMs } from "@zoonk/utils/time-zone";

const HOUR_AT = "YYYY-MM-DDT".length;
const DAYS_A_NAME_IS_ENOUGH = 6;

type Clocks = { now: number; schools: readonly { id: string; timeZone: string }[] };

/** What day it is at each school, by its own clock. */
export function getDays({ now, schools }: Clocks): ReadonlyMap<string, string> {
  return new Map(
    schools.map(({ id, timeZone }) => [id, getIsoDay({ now: new Date(now), timeZone })]),
  );
}

/**
 * What falls today at its own school. A phone keeps tomorrow too, and a page may stay open past midnight, so a day is
 * never taken for the one it was read on.
 */
export function pickToday<One extends { day: string; schoolId: string }>({
  from,
  ...clocks
}: Clocks & { from: readonly One[] }): One[] {
  const days = getDays(clocks);
  return from.filter(({ day, schoolId }) => days.get(schoolId) === day);
}

/** "Monday". A day further than a week away says its date too. */
export function showComingDay({
  day,
  locale,
  today,
}: {
  day: string;
  locale: string;
  today: string;
}): string {
  return day <= addIsoDays({ day: today, days: DAYS_A_NAME_IS_ENOUGH })
    ? formatIsoDate({ isoDate: day, locale, role: "weekday", today })
    : formatIsoDate({ isoDate: day, locale, today, weekday: true, year: "never" });
}

/** The same, with "today" and "tomorrow" said as people say them. Written for the middle of a line. */
export function showNearDay({ day, locale, today }: Parameters<typeof showComingDay>[0]): string {
  const near = [today, addIsoDays({ day: today, days: 1 })].indexOf(day);

  return near === -1
    ? showComingDay({ day, locale, today })
    : formatNearDay({ days: near, locale });
}

/** "Wed", for under a circle. A day further than a week away is its date: "Jan 14". */
export function showShortDay({ day, locale, today }: Parameters<typeof showComingDay>[0]): string {
  return day <= addIsoDays({ day: today, days: DAYS_A_NAME_IS_ENOUGH })
    ? formatWeekdayName({ locale, weekday: parseIsoDay(day).getUTCDay(), width: "short" })
    : formatIsoDate({ isoDate: day, locale, today, year: "never" });
}

/** "Tuesday" for the last few days, and with its date before that. */
export function showPastDay({ day, locale, today }: Parameters<typeof showComingDay>[0]): string {
  return day >= addIsoDays({ day: today, days: -DAYS_A_NAME_IS_ENOUGH })
    ? formatIsoDate({ isoDate: day, locale, role: "weekday", today })
    : formatIsoDate({ isoDate: day, locale, today, weekday: true, year: "never" });
}

/** 24-hour, on the school's clock and never the reader's. */
export function getTimeOfDay(at: string, timeZone: string): string {
  const date = new Date(at);
  const local = new Date(date.getTime() + getTimeZoneOffsetMs({ date, timeZone }));
  return local.toISOString().slice(HOUR_AT, HOUR_AT + "HH:MM".length);
}

/** The same as its reader writes one. It reads no clock, so a page can be ready before the tap. */
export function showTimeOfDay({
  at,
  locale,
  timeZone,
}: {
  at: string;
  locale: string;
  timeZone: string;
}): string {
  return formatTimeOfDay({ locale, time: getTimeOfDay(at, timeZone) });
}

/** An instant as the school's own clock and calendar show it, for a reader who may be somewhere else. */
export function showSchoolMoment({
  at,
  locale,
  timeZone,
  ...options
}: DateFormat & { at: string; locale: string; timeZone: string }): { day: string; time: string } {
  const isoDate = getIsoDay({ now: new Date(at), timeZone });
  const today = getIsoDay({ now: new Date(), timeZone });

  return {
    day: formatIsoDate({ ...options, isoDate, locale, today }),
    time: showTimeOfDay({ at, locale, timeZone }),
  };
}
