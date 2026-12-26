import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { daysBetween, toIsoDay } from "@zoonk/utils/calendar-day";
import { type DateRole, formatIsoDate, formatWeekdayName } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";

const DAYS_BY_NAME = 7;

/** Nearer than this, a day says its year only by being near: Jan 2, on the last days of December. */
const DAYS_WITHOUT_YEAR = 180;

function getYear(away: number): "never" | undefined {
  return Math.abs(away) < DAYS_WITHOUT_YEAR ? "never" : undefined;
}

export function useDayWords(today: Date) {
  const t = useExtracted();
  const locale = useAppLocale();

  return (day: Date, role: DateRole = "row"): string => {
    const away = daysBetween(today, day);

    if (away === 0) {
      return t("Today");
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

export function Day({ day, today }: { day: Date; today: Date }) {
  const words = useDayWords(today);
  return <time dateTime={toIsoDay(day)}>{words(day)}</time>;
}

/** By when, or since when it's late, for whoever has it, their lead and whoever runs the training. */
function useDueWords(today: Date) {
  const t = useExtracted();
  const words = useDayWords(today);

  return (day: Date, role: DateRole = "sentence"): string => {
    const away = daysBetween(today, day);

    if (away < 0) {
      return t({
        description:
          "Beside something somebody was to do by a day that passed: {day}, such as January 5.",
        message: "Late since {day}",
        values: { day: words(day, role) },
      });
    }

    return away === 0
      ? t("Today")
      : t({
          description:
            "The day something is for, over its title. {day} is a weekday, such as Friday, or a date, such as January 15.",
          message: "By {day}",
          values: { day: words(day, role) },
        });
  };
}

/** For the body of a row: a day goes under a course's name that would have less than half a phone beside it. */
export const DAY_UNDER_CLASS = "*:first:basis-48";

export function ByDay({ day, today }: { day: Date | null; today: Date }) {
  const words = useDueWords(today);
  return day && words(day);
}

/** In a row, where a day would be: nobody waits for it for now. */
export function ExcusedMark() {
  const t = useExtracted();

  return t({
    description: "At the end of a course's row: the person doesn't need to take it for now.",
    message: "Excused",
  });
}
