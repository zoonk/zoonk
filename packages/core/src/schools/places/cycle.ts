import { addIsoDays, daysBetweenIsoDays } from "@zoonk/utils/calendar-day";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { type CalendarDay } from "./calendar";
import { getWeekday } from "./date-rules";
import { type YearRules } from "./year-schema";

function getDayOfWeek(date: string): number {
  return getWeekday(date) || DAYS_PER_WEEK;
}

export function hasClasses({ kind }: Pick<CalendarDay, "kind">): boolean {
  return kind === "class" || kind === "make-up";
}

/**
 * Which day of the school's cycle a date is, from 1. Null when it has no classes. A timetable is written by
 * these days, so A and B days keep taking turns over a holiday.
 */
export function getCycleDay({
  calendar,
  date,
  rules: { cycle, starts },
}: {
  /** A grade's, from `buildCalendar`. */
  calendar: readonly CalendarDay[];
  date: string;
  rules: Pick<YearRules, "cycle" | "starts">;
}): number | null {
  const place = calendar.filter((day) => hasClasses(day)).findIndex((day) => day.date === date);

  if (place === -1) {
    return null;
  }

  if (cycle.by === "classDay") {
    return (place % cycle.days) + 1;
  }

  const firstMonday = addIsoDays({ day: starts, days: 1 - getDayOfWeek(starts) });
  const week = Math.floor(daysBetweenIsoDays({ from: firstMonday, to: date }) / DAYS_PER_WEEK);
  return (week % cycle.weeks) * DAYS_PER_WEEK + getDayOfWeek(date);
}
