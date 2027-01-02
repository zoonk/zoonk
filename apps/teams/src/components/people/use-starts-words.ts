import { useFormatIsoDate, useIsoToday } from "@zoonk/learn/_utils/iso-date";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { daysBetween, toIsoDay } from "@zoonk/utils/calendar-day";
import { formatWeekdayName } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";

const DAYS_BY_NAME = 7;

/** “Starts Friday”, beside somebody who isn't there yet. */
export function useStartsWords(): (firstDay: Date) => string {
  const t = useExtracted();
  const locale = useAppLocale();
  const formatDate = useFormatIsoDate();
  const today = new Date(useIsoToday());

  return (firstDay) =>
    t({
      description:
        "A label beside somebody new at a company. {day} is a weekday or a date, such as Thursday or Jan 15.",
      message: "Starts {day}",
      values: {
        day:
          daysBetween(today, firstDay) < DAYS_BY_NAME
            ? formatWeekdayName({ locale, weekday: firstDay.getUTCDay() })
            : formatDate(toIsoDay(firstDay)),
      },
    });
}
