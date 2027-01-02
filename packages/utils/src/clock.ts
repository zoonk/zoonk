const MINUTES_PER_HOUR = 60;

/** "09:30" as minutes from midnight. */
export function toMinuteOfDay(clock: string): number {
  const [hours = 0, minutes = 0] = clock.split(":").map(Number);
  return hours * MINUTES_PER_HOUR + minutes;
}

export function toClock(minuteOfDay: number): string {
  const hours = String(Math.floor(minuteOfDay / MINUTES_PER_HOUR)).padStart(2, "0");
  return `${hours}:${String(minuteOfDay % MINUTES_PER_HOUR).padStart(2, "0")}`;
}
