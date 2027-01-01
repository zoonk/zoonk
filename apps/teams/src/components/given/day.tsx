import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { daysBetween, latest, toIsoDay } from "@zoonk/utils/calendar-day";
import { type DateRole, formatIsoDate, formatWeekdayName } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";

const DAYS_BY_NAME = 7;

/** Nearer than this, a day says its year only by being near: Jan 2, on the last days of December. */
const DAYS_WITHOUT_YEAR = 180;

function getYear(away: number): "always" | "never" {
  return Math.abs(away) < DAYS_WITHOUT_YEAR ? "never" : "always";
}

export function useDayWords(today: Date) {
  const t = useExtracted();
  const locale = useAppLocale();

  return (day: Date, role: DateRole = "row"): string => {
    const away = daysBetween(today, day);

    if (away === 0) {
      return role === "sentence"
        ? t({ description: "Inside a sentence, such as “by today”.", message: "today" })
        : t("Today");
    }

    if (away > 0 && away < DAYS_BY_NAME) {
      const width = role === "sentence" ? "long" : "short";
      return formatWeekdayName({ locale, weekday: day.getUTCDay(), width });
    }

    return formatIsoDate({
      isoDate: toIsoDay(day),
      locale,
      role,
      today: toIsoDay(today),
      year: getYear(away),
    });
  };
}

/** The day something is for. One that passed is for today: nothing here says somebody is late. */
export function useDueWords(today: Date) {
  const words = useDayWords(today);
  return (day: Date, role?: DateRole): string => words(latest(day, today), role);
}

export function useDateWords(today: Date) {
  const locale = useAppLocale();

  return (isoDate: string): string =>
    formatIsoDate({
      isoDate,
      locale,
      today: toIsoDay(today),
      weekday: true,
      year: getYear(daysBetween(today, new Date(isoDate))),
    });
}
