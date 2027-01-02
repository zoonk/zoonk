import { toIsoDay } from "@zoonk/utils/calendar-day";
import { formatIsoDate } from "@zoonk/utils/date-format";

/**
 * Keeps the persisted UTC date-only value. The year shows only for an earlier year than the newest
 * day's: a year of squares can hold two Oct 12s.
 */
export function getProgressDayFormatter({
  locale,
  newest,
}: {
  locale: string;
  newest: Date | undefined;
}): (date: Date) => string {
  const latest = newest ? toIsoDay(newest) : null;

  return (date: Date) =>
    formatIsoDate({
      isoDate: toIsoDay(date),
      locale,
      today: latest ?? toIsoDay(date),
      ...(!latest && { year: "always" as const }),
    });
}
