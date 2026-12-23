import { addIsoDays } from "@zoonk/utils/calendar-day";
import { formatIsoDate } from "@zoonk/utils/date-format";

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
