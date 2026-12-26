import { toClock, toMinuteOfDay } from "@zoonk/utils/clock";

const QUARTER_HOUR = 15;

const LAST_QUARTER = toMinuteOfDay("23:45");

/** Reminders go out every 15 minutes, so a time between quarters would arrive later than it says. */
export function isQuarterHour(time: string): boolean {
  return toMinuteOfDay(time) % QUARTER_HOUR === 0;
}

/** The nearest quarter hour, but never past 23:45, which would move the reminder to the next day. */
export function roundToQuarterHour(time: string): string {
  return toClock(
    Math.min(Math.round(toMinuteOfDay(time) / QUARTER_HOUR) * QUARTER_HOUR, LAST_QUARTER),
  );
}
