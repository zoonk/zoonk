import { addIsoDays, toIsoDay } from "@zoonk/utils/calendar-day";
import { getSchoolDay } from "../access/school-day";
import { type CalendarDay } from "../places/calendar";
import { type YearRules } from "../places/year-schema";
import { listMeetings } from "./class-meets";
import { toInstant } from "./school-time";

/** Past a week off, and not past the holidays in the middle of a year. */
const DAYS_AHEAD = 14;

/** The next time a class has any of these subjects. Null when nobody gave them an hour. */
export function findNextMeeting({
  calendar,
  now,
  rules,
  subjects,
  timeZone,
}: {
  /** Its grade's, from `buildCalendar`. */
  calendar: readonly CalendarDay[];
  now: Date;
  rules: YearRules;
  subjects: readonly { meets: unknown }[];
  timeZone: string;
}): { day: string; starts: string } | null {
  const today = toIsoDay(getSchoolDay({ now, timeZone }));
  const from = rules.starts > today ? rules.starts : today;

  return (
    Array.from({ length: DAYS_AHEAD + 1 }, (_, days) => addIsoDays({ day: from, days }))
      .values()
      .map((day) =>
        subjects
          .flatMap(({ meets }) => listMeetings({ calendar, date: day, meets, rules }))
          .flatMap(({ ends, starts }) =>
            starts !== null && toInstant({ day, time: ends, timeZone }) > now
              ? [{ day, starts }]
              : [],
          )
          .toSorted((a, b) => a.starts.localeCompare(b.starts)),
      )
      .find((meetings) => meetings.length > 0)?.[0] ?? null
  );
}
