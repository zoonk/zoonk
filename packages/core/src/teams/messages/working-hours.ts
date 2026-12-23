import { MS_PER_DAY, MS_PER_MINUTE } from "@zoonk/utils/date";
import { getDateInTimeZone, getTimeZoneOffsetMs } from "@zoonk/utils/time-zone";
import { z } from "zod";

const CLOCK = /^(?:[01]\d|2[0-3]):[0-5]\d$/u;
const DAYS_IN_WEEK = 7;
const MINUTES_PER_HOUR = 60;

/** When messages may leave, in the time zone of whoever gets them. A day is 1 for Monday to 7 for Sunday. */
export const workingHoursSchema = z
  .strictObject({
    days: z.array(z.int().min(1).max(DAYS_IN_WEEK)).min(1).max(DAYS_IN_WEEK),
    from: z.string().regex(CLOCK),
    to: z.string().regex(CLOCK),
  })
  .refine(({ from, to }) => from < to, { path: ["to"] });

export type WorkingHours = z.infer<typeof workingHoursSchema>;

const OFFICE_DAYS = 5;

const OFFICE_HOURS: WorkingHours = {
  days: Array.from({ length: OFFICE_DAYS }, (_, index) => index + 1),
  from: "09:00",
  to: "18:00",
};

/** The first that's set: a team's own hours, then the company's, then Monday to Friday, 9 to 6. */
export function pickWorkingHours(saved: readonly unknown[]): WorkingHours {
  const own = saved
    .map((hours) => workingHoursSchema.safeParse(hours))
    .find(({ success }) => success);

  return own?.data ?? OFFICE_HOURS;
}

function toMinutes(clock: string): number {
  const [hours = 0, minutes = 0] = clock.split(":").map(Number);
  return hours * MINUTES_PER_HOUR + minutes;
}

/** The instant a clock on their wall shows this time on this day. */
function toInstant({ clock, day, timeZone }: { clock: string; day: Date; timeZone: string }): Date {
  const wall = day.getTime() + toMinutes(clock) * MS_PER_MINUTE;
  const near = new Date(wall - getTimeZoneOffsetMs({ date: new Date(wall), timeZone }));
  return new Date(wall - getTimeZoneOffsetMs({ date: near, timeZone }));
}

export function isWorkingDay(day: Date, { days }: WorkingHours): boolean {
  return days.includes(day.getUTCDay() || DAYS_IN_WEEK);
}

function addDays(day: Date, count: number): Date {
  return new Date(day.getTime() + count * MS_PER_DAY);
}

const WEEK = Array.from({ length: DAYS_IN_WEEK + 1 }, (_, index) => index);

/** The first instant from `after` on that's inside their working hours: `after` itself when it already is. */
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
      isWorkingDay(candidate, hours) &&
      toInstant({ clock: hours.to, day: candidate, timeZone }) > after,
  );

  const start = toInstant({ clock: hours.from, day: day ?? today, timeZone });
  return start > after ? start : after;
}

/** When the last working day before `day` starts, such as Friday morning for somebody who starts on Monday. */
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
    isWorkingDay(candidate, hours),
  );

  return toInstant({ clock: hours.from, day: before ?? addDays(day, -1), timeZone });
}
