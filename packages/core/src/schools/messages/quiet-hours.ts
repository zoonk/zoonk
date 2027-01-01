import { addIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { toInstant } from "../day/school-time";

/** Times of the school's own clock, "20:00". Over midnight when `from` is the later one, off when they're equal. */
export type QuietHours = { from: string; to: string };

function getLocalTime(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    hourCycle: "h23",
    minute: "2-digit",
    timeZone,
  }).format(now);
}

/** Whether the school's evening came. Before sunrise it's still the quiet of the night before. */
export function isEvening({
  now,
  quiet: { from, to },
  timeZone,
}: {
  now: Date;
  quiet: QuietHours;
  timeZone: string;
}): boolean {
  return from > to && getLocalTime(now, timeZone) >= from;
}

/** When it may go out: now, or when the school's quiet hours end. */
export function afterQuietHours({
  now,
  quiet: { from, to },
  timeZone,
}: {
  now: Date;
  quiet: QuietHours;
  timeZone: string;
}): Date {
  const time = getLocalTime(now, timeZone);
  const isOverMidnight = from > to;
  const isQuiet = isOverMidnight ? time >= from || time < to : time >= from && time < to;

  if (!isQuiet) {
    return now;
  }

  const today = getIsoDay({ now, timeZone });
  const day = isOverMidnight && time >= from ? addIsoDays({ day: today, days: 1 }) : today;
  return toInstant({ after: now, day, time: to, timeZone });
}
