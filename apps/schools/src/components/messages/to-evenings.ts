/** One hour of a week, by the school's clock. */
export type WeekHour = { day: string; hour: number };

const LAST_HOUR = 23;

const toClock = (hour: number) => `${String(hour).padStart(2, "0")}:00`;

/** Hours one after the other are one evening, so talks go on across them without a gap. */
export function toEvenings(
  hours: readonly WeekHour[],
): { day: string; ends: string; starts: string }[] {
  const ordered = hours.toSorted((a, b) => a.day.localeCompare(b.day) || a.hour - b.hour);

  const spans = ordered.reduce<{ day: string; from: number; to: number }[]>(
    (earlier, { day, hour }) => {
      const last = earlier.at(-1);

      return last && last.day === day && last.to === hour
        ? [...earlier.slice(0, -1), { ...last, to: hour + 1 }]
        : [...earlier, { day, from: hour, to: hour + 1 }];
    },
    [],
  );

  return spans.map(({ day, from, to }) => ({
    day,
    // A day has no 24:00, so its last hour ends a minute before.
    ends: to > LAST_HOUR ? "23:59" : toClock(to),
    starts: toClock(from),
  }));
}
