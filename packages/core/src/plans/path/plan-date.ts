import { addDays, toIsoDay } from "@zoonk/utils/calendar-day";
import { DAYS_PER_WEEK, parseLocalDate } from "@zoonk/utils/date";

const SUNDAY = 0;

const MAX_CACHED_ISO_DATES = 4096;
const isoDateByTime = new Map<number, string>();

export function toIsoDate(date: Date): string {
  const time = date.getTime();
  const cached = isoDateByTime.get(time);

  if (cached !== undefined) {
    return cached;
  }

  const isoDate = toIsoDay(date);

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
function getEndOfWeek(date: Date): Date {
  const weekday = date.getUTCDay();
  return addDays(date, weekday === SUNDAY ? 0 : DAYS_PER_WEEK - weekday);
}

export function getStartOfWeek(date: Date): Date {
  return addDays(getEndOfWeek(date), 1 - DAYS_PER_WEEK);
}
