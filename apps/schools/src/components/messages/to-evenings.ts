/** One hour of a week, by the school's clock. */
export type WeekHour = { day: string; hour: number };
/** From one time to another of a day, by the same clock. */
export type Evening = { day: string; ends: string; starts: string };

const LAST_HOUR = 23;

const toClock = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

/** Hours one after the other are one evening, so talks go on across them without a gap. */
export function toEvenings(hours: readonly WeekHour[]): Evening[] {
  const ordered = hours.toSorted((a, b) => a.day.localeCompare(b.day) || a.hour - b.hour);

  const spans: { day: string; from: number; to: number }[] = [];

  ordered.forEach(({ day, hour }) => {
    const last = spans.at(-1);

    if (last?.day === day && last.to === hour) {
      last.to = hour + 1;
    } else {
      spans.push({ day, from: hour, to: hour + 1 });
    }
  });

  return spans.map(({ day, from, to }) => ({
    day,
    // A day has no 24:00, so its last hour ends a minute before.
    ends: to > LAST_HOUR ? "23:59" : toClock(to),
    starts: toClock(from),
  }));
}
