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

/** Always the date, for a sentence that no language writes with “today”: “Done on January 5”, “Away until Jan 5”. */
export function usePlainDate(today: Date) {
  const locale = useAppLocale();

  return (day: Date, role: DateRole = "sentence"): string =>
    formatIsoDate({
      isoDate: toIsoDay(day),
      locale,
      role,
      today: toIsoDay(today),
      year: getYear(daysBetween(today, day)),
    });
}

/** A day within a week is its weekday, and any other its date. */
function useNearDay(today: Date) {
  const locale = useAppLocale();
  const toDate = usePlainDate(today);

  return (day: Date, role: "row" | "sentence"): string => {
    const away = daysBetween(today, day);
    const width = role === "sentence" ? "long" : "short";

    return away > 0 && away < DAYS_BY_NAME
      ? formatWeekdayName({ locale, weekday: day.getUTCDay(), width })
      : toDate(day, role);
  };
}

/** A day on its own: “Today”, “Fri” or “Jan 5”. */
export function useDayWords(today: Date) {
  const t = useExtracted();
  const toNear = useNearDay(today);
  return (day: Date): string => (daysBetween(today, day) === 0 ? t("Today") : toNear(day, "row"));
}

/** The day something is for, on its own. One that passed is for today: nothing here says somebody is late. */
export function useDueWords(today: Date) {
  const words = useDayWords(today);
  return (day: Date): string => words(latest(day, today));
}

export type DueValues = { day: string; isToday: "no" | "yes" };

/**
 * The same day for a sentence, which has words of its own for today: “by today” reads as “so far” in German and
 * Portuguese, and Spanish and French can't say it with the article a date needs.
 */
export function useDueValues(today: Date) {
  const toNear = useNearDay(today);

  return (day: Date): DueValues => ({
    day: toNear(day, "sentence"),
    isToday: day <= today ? "yes" : "no",
  });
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
