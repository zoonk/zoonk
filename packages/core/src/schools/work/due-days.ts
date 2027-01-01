import { addIsoDays, getWeekday } from "@zoonk/utils/calendar-day";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { toInstant } from "../day/school-time";
import { type CalendarDay, buildCalendar } from "../places/calendar";
import { type YearRules } from "../places/year-schema";

const LAST_MINUTE = "23:59";

function getMonday(day: string): string {
  return addIsoDays({ day, days: -((getWeekday(day) + DAYS_PER_WEEK - 1) % DAYS_PER_WEEK) });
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

  const nextMonday = addIsoDays({ day: getMonday(today), days: DAYS_PER_WEEK });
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

/** What can be picked as the day of a class's work: the usual two, or any other until its year ends. */
export function readDueDays({
  gradeKeys,
  rules,
  today,
}: {
  gradeKeys: readonly string[];
  rules: YearRules;
  today: string;
}) {
  const calendar = buildCalendar({ grade: gradeKeys[0] ?? "", rules });
  return { dueDays: listDueDays({ calendar, today }), lastDay: rules.ends };
}

/** Work for a day can be handed in until that day ends, and for any day whenever. */
export function toDueAt({
  dueOn,
  timeZone,
}: {
  dueOn: string | null;
  timeZone: string;
}): Date | null {
  return dueOn ? toInstant({ day: dueOn, time: LAST_MINUTE, timeZone }) : null;
}
