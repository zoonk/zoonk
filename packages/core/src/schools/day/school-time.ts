import { getIsoDay, parseIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { getTimeZoneOffsetMs } from "@zoonk/utils/time-zone";
import { toMinutes } from "./clock-time";

/** The real moment a clock at the school says this time. Marina's two schools may be an hour apart. */
export function toInstant({
  after,
  day,
  time,
  timeZone,
}: {
  /** It's still to come after this, since a clock that goes back says the same time twice. */
  after?: Date;
  day: string;
  time: string;
  timeZone: string;
}): Date {
  const wall = parseIsoDay(day).getTime() + toMinutes(time) * MS_PER_MINUTE;

  const near = new Date(wall - getTimeZoneOffsetMs({ date: new Date(wall), timeZone }));
  // The offset at that moment, on the two days a year it changes.
  const found = new Date(wall - getTimeZoneOffsetMs({ date: near, timeZone }));

  return after && found <= after
    ? new Date(wall - getTimeZoneOffsetMs({ date: after, timeZone }))
    : found;
}

/** A class nobody gave a time is over with its day. */
export function isClassOver({
  day,
  ends,
  now,
  timeZone,
}: {
  day: string;
  ends: string | null;
  now: Date;
  timeZone: string;
}): boolean {
  return ends === null
    ? day < getIsoDay({ now, timeZone })
    : toInstant({ day, time: ends, timeZone }) <= now;
}
