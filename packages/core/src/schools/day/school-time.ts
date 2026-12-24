import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { getTimeZoneOffsetMs } from "@zoonk/utils/time-zone";

const MINUTES_IN_AN_HOUR = 60;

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
  const [hours = 0, minutes = 0] = time.split(":").map(Number);

  const wall =
    Date.parse(`${day}T00:00:00Z`) + (hours * MINUTES_IN_AN_HOUR + minutes) * MS_PER_MINUTE;

  const near = new Date(wall - getTimeZoneOffsetMs({ date: new Date(wall), timeZone }));
  // The offset at that moment, on the two days a year it changes.
  const found = new Date(wall - getTimeZoneOffsetMs({ date: near, timeZone }));

  return after && found <= after
    ? new Date(wall - getTimeZoneOffsetMs({ date: after, timeZone }))
    : found;
}
