import { z } from "zod";
import { type CalendarDay } from "../places/calendar";
import { getCycleDay } from "../places/cycle";
import { type YearRules } from "../places/year-schema";

const timeSchema = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/u);

/** `ClassSubject.meets`: `day` is one of the year's cycle, and times are the school's clock. */
export const classMeetsSchema = z.array(
  z
    .strictObject({ day: z.int().min(1), ends: timeSchema, starts: timeSchema })
    .refine(({ ends, starts }) => starts < ends, "A class ends after it starts"),
);

/** Null times are a class that meets that day and nobody has said when. */
export type Meeting = { ends: string; starts: string } | { ends: null; starts: null };

const SOME_TIME: Meeting = { ends: null, starts: null };

/** When a subject meets on a date, in order. Empty on a day without it. */
export function listMeetings({
  calendar,
  date,
  meets,
  rules,
}: {
  /** Its grade's, from `buildCalendar`. */
  calendar: readonly CalendarDay[];
  date: string;
  meets: unknown;
  rules: Pick<YearRules, "cycle" | "starts">;
}): Meeting[] {
  const day = getCycleDay({ calendar, date, rules });

  if (day === null) {
    return [];
  }

  const times = classMeetsSchema.parse(meets);

  const meetings = times
    .filter((time) => time.day === day)
    .map(({ ends, starts }) => ({ ends, starts }))
    .toSorted((a, b) => a.starts.localeCompare(b.starts));

  if (meetings.length > 0) {
    return meetings;
  }

  // Nobody writes a timetable for the Saturday that makes up for a storm.
  const isMakeUp = calendar.some((one) => one.date === date && one.kind === "make-up");
  return times.length === 0 || isMakeUp ? [SOME_TIME] : [];
}
