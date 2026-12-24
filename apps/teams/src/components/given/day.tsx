import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { type DateRole, formatIsoDate, formatWeekdayName } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";

const DAYS_BY_NAME = 7;

function toIsoDay(day: Date): string {
  return day.toISOString().slice(0, "2027-01-15".length);
}

function daysAway(day: Date, today: Date): number {
  return Math.round((day.getTime() - today.getTime()) / MS_PER_DAY);
}

/** A day the way somebody says it from `today`: Today, Fri, Jan 15, or with its year when that's another one. */
export function useDayWords(today: Date) {
  const t = useExtracted();
  const locale = useAppLocale();

  return (day: Date, role: DateRole = "row"): string => {
    const away = daysAway(day, today);

    if (away === 0) {
      return t("Today");
    }

    if (away > 0 && away < DAYS_BY_NAME) {
      const width = role === "sentence" ? "long" : "short";
      return formatWeekdayName({ locale, weekday: day.getUTCDay(), width });
    }

    return formatIsoDate({ isoDate: toIsoDay(day), locale, role, today: toIsoDay(today) });
  };
}

export function Day({ day, today }: { day: Date; today: Date }) {
  const words = useDayWords(today);
  return <time dateTime={toIsoDay(day)}>{words(day)}</time>;
}

/** "By Friday", over what somebody does first. Nothing once the day passed: it's still first, and never late. */
export function ByDay({ day, today }: { day: Date | null; today: Date }) {
  const t = useExtracted();
  const words = useDayWords(today);

  if (!day || day < today) {
    return null;
  }

  return daysAway(day, today) === 0
    ? t("Today")
    : t({
        description:
          "The day something is for, over its title. {day} is a weekday, such as Friday, or a date, such as January 15.",
        message: "By {day}",
        values: { day: words(day, "sentence") },
      });
}
