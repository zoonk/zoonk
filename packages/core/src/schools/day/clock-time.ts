import { MINUTES_PER_DAY, MINUTES_PER_HOUR } from "@zoonk/utils/date";

/** A clock's "07:50" as minutes into its day. */
export function toMinutes(time: string): number {
  const [hours = 0, minutes = 0] = time.split(":").map(Number);
  return hours * MINUTES_PER_HOUR + minutes;
}

export function toClock(minutes: number): string {
  const inDay = minutes % MINUTES_PER_DAY;

  return [Math.floor(inDay / MINUTES_PER_HOUR), inDay % MINUTES_PER_HOUR]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}
