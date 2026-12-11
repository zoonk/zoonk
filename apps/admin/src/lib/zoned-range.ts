import { toUTCMidnight } from "@zoonk/utils/date";
import { getDayStartInTimeZone } from "@zoonk/utils/time-zone";

function getNextDay(day: Date): Date {
  return new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate() + 1));
}

/**
 * The instants a span of calendar days covers in a zone, for reading timestamp columns: from the
 * first day's midnight to just before the midnight after the last day. Days are UTC-midnight Dates.
 */
export function getZonedRange({
  end,
  start,
  timeZone,
}: {
  end: Date;
  start: Date;
  timeZone: string;
}): { end: Date; start: Date } {
  const nextDayStart = getDayStartInTimeZone({ day: getNextDay(toUTCMidnight(end)), timeZone });

  return {
    end: new Date(nextDayStart.getTime() - 1),
    start: getDayStartInTimeZone({ day: toUTCMidnight(start), timeZone }),
  };
}
