import { addIsoDays } from "@zoonk/utils/calendar-day";
import { type CalendarDay } from "../places/calendar";

const DAYS_IN_A_WEEK = 7;

function getMonday(day: string): string {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  return addIsoDays({ day, days: -((weekday + DAYS_IN_A_WEEK - 1) % DAYS_IN_A_WEEK) });
}

/**
 * The two days work is usually for: the last with classes this week and the first of the next one that has
 * any. Holidays and weekends are never offered. Near the end of a year there may be one, or none.
 */
export function listDueDays({
  calendar,
  today,
}: {
  calendar: readonly Pick<CalendarDay, "date" | "kind">[];
  today: string;
}): string[] {
  const ahead = calendar
    .filter(({ date, kind }) => date > today && (kind === "class" || kind === "make-up"))
    .map(({ date }) => date);

  const nextMonday = addIsoDays({ day: getMonday(today), days: DAYS_IN_A_WEEK });
  const thisWeek = ahead.findLast((day) => day < nextMonday);
  const later = ahead.filter((day) => day >= nextMonday);

  if (thisWeek) {
    return [thisWeek, ...later.slice(0, 1)];
  }

  // On a Friday, the week ahead is the one people mean.
  const [first] = later;
  const last = first && later.findLast((day) => getMonday(day) === getMonday(first));
  return [...new Set([first, last].filter((day) => day !== undefined))];
}
