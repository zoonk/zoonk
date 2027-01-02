import { addDays } from "@zoonk/utils/calendar-day";
import { toMinuteOfDay } from "@zoonk/utils/clock";
import { DAYS_PER_WEEK, MS_PER_HOUR, MS_PER_MINUTE } from "@zoonk/utils/date";
import { getDateInTimeZone, getTimeZoneOffsetMs } from "@zoonk/utils/time-zone";
import { z } from "zod";
import { isWorkingDay } from "../work/_utils/days";

const CLOCK = /^(?:[01]\d|2[0-3]):[0-5]\d$/u;

/** In the time zone of whoever gets them. A day is 1 for Monday to 7 for Sunday. */
export const workingHoursSchema = z
  .strictObject({
    days: z.array(z.int().min(1).max(DAYS_PER_WEEK)).min(1).max(DAYS_PER_WEEK),
    from: z.string().regex(CLOCK),
    to: z.string().regex(CLOCK),
  })
  // Messages leave four times an hour, so a shorter while could have none.
  .refine(
    ({ from, to }) => toMinuteOfDay(to) - toMinuteOfDay(from) >= MS_PER_HOUR / MS_PER_MINUTE,
    { path: ["to"] },
  );

export type WorkingHours = z.infer<typeof workingHoursSchema>;

const OFFICE_DAYS = 5;

const OFFICE_HOURS: WorkingHours = {
  days: Array.from({ length: OFFICE_DAYS }, (_, index) => index + 1),
  from: "09:00",
  to: "18:00",
};

export function pickWorkingHours(saved: readonly unknown[]): WorkingHours {
  const own = saved
    .map((hours) => workingHoursSchema.safeParse(hours))
    .find(({ success }) => success);

  return own?.data ?? OFFICE_HOURS;
}

function toInstant({ clock, day, timeZone }: { clock: string; day: Date; timeZone: string }): Date {
  const wall = day.getTime() + toMinuteOfDay(clock) * MS_PER_MINUTE;
  const near = new Date(wall - getTimeZoneOffsetMs({ date: new Date(wall), timeZone }));
  return new Date(wall - getTimeZoneOffsetMs({ date: near, timeZone }));
}

const WEEK = Array.from({ length: DAYS_PER_WEEK + 1 }, (_, index) => index);

export function getWorkingMoment({
  after,
  hours,
  timeZone,
}: {
  after: Date;
  hours: WorkingHours;
  timeZone: string;
}): Date {
  const today = getDateInTimeZone({ date: after, timeZone });

  const day = WEEK.map((count) => addDays(today, count)).find(
    (candidate) =>
      isWorkingDay(candidate, hours.days) &&
      toInstant({ clock: hours.to, day: candidate, timeZone }) > after,
  );

  const start = toInstant({ clock: hours.from, day: day ?? today, timeZone });
  return start > after ? start : after;
}

export function getWorkingMomentBefore({
  day,
  hours,
  timeZone,
}: {
  day: Date;
  hours: WorkingHours;
  timeZone: string;
}): Date {
  const before = WEEK.map((count) => addDays(day, -count - 1)).find((candidate) =>
    isWorkingDay(candidate, hours.days),
  );

  return toInstant({ clock: hours.from, day: before ?? addDays(day, -1), timeZone });
}
