import { addIsoDays, getIsoDay } from "@zoonk/utils/calendar-day";
import { toInstant } from "../day/school-time";

/** Times of the school's own clock, "20:00". Over midnight when `from` is the later one, off when they're equal. */
export type QuietHours = { from: string; to: string };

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
  const time = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    hourCycle: "h23",
    minute: "2-digit",
    timeZone,
  }).format(now);

  const isOverMidnight = from > to;
  const isQuiet = isOverMidnight ? time >= from || time < to : time >= from && time < to;

  if (!isQuiet) {
    return now;
  }

  const today = getIsoDay({ now, timeZone });
  const day = isOverMidnight && time >= from ? addIsoDays({ day: today, days: 1 }) : today;
  return toInstant({ after: now, day, time: to, timeZone });
}
