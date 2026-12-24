import { addIsoDays } from "@zoonk/utils/calendar-day";
import { formatIsoDate } from "@zoonk/utils/date-format";
import { getTimeZoneOffsetMs } from "@zoonk/utils/time-zone";

const HOUR_AT = "YYYY-MM-DDT".length;
const DAYS_A_NAME_IS_ENOUGH = 6;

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
    : formatIsoDate({ isoDate: day, locale, today, weekday: true });
}

/** 24-hour, on the school's clock and never the reader's. */
export function getTimeOfDay(at: string, timeZone: string): string {
  const date = new Date(at);
  const local = new Date(date.getTime() + getTimeZoneOffsetMs({ date, timeZone }));
  return local.toISOString().slice(HOUR_AT, HOUR_AT + "HH:MM".length);
}
