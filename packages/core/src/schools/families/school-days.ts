import { z } from "zod";
import { type CalendarDay } from "../places/calendar";
import { hasClasses } from "../places/cycle";
import { localizedSchema } from "../places/place-schema";

export const comingSchema = z.object({
  day: z.iso.date(),
  /** `closed` is a day without classes, and `event` something the school does that day. */
  kind: z.enum(["closed", "event", "test", "work"]),
  lessonId: z.string().nullable(),
  name: localizedSchema.nullable(),
  /** The day it opens, for a test that stays open until `day`. Null for anything else. */
  opensOn: z.iso.date().nullable(),
  title: z.string().nullable(),
});

/** The days without classes from tomorrow on, and what the school does on any day, today's too. */
export function listSchoolDays({
  calendar,
  last,
  today,
}: {
  calendar: readonly CalendarDay[];
  last: string;
  today: string;
}): z.output<typeof comingSchema>[] {
  return calendar
    .filter(({ date }) => date >= today && date <= last)
    .flatMap((day) => {
      const { date, events, holiday, title } = day;
      const isClosed = date > today && !hasClasses(day) && (holiday ?? title);

      return [
        ...(isClosed
          ? [
              {
                day: date,
                kind: "closed" as const,
                lessonId: null,
                name: holiday,
                opensOn: null,
                title,
              },
            ]
          : []),
        ...events.map((event) => ({
          day: date,
          kind: "event" as const,
          lessonId: null,
          name: null,
          opensOn: null,
          title: event,
        })),
      ];
    });
}
