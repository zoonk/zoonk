import { addIsoDays } from "@zoonk/utils/calendar-day";
import { type OwnDay, type YearCalendar } from "./year-view";

/** Days that go together in a list: a week off is one row, and so is a holiday. */
export type DayGroup = {
  ends: string;
  /** What the school added itself, and may take back. Empty for one of the place's holidays. */
  own: OwnDay[];
  kind: OwnDay["kind"] | "holiday";
  starts: string;
  title: string | null;
};

const isSame = (a: OwnDay, b: OwnDay) =>
  a.kind === b.kind && a.title === b.title && JSON.stringify(a.for) === JSON.stringify(b.for);

function groupOwnDays(days: readonly OwnDay[]): DayGroup[] {
  return days.reduce<DayGroup[]>((groups, day) => {
    const last = groups.at(-1);
    const [first] = last?.own ?? [];

    const follows =
      last && first && isSame(first, day) && addIsoDays({ day: last.ends, days: 1 }) === day.date;

    if (follows) {
      last.ends = day.date;
      last.own.push(day);
    } else {
      groups.push({
        ends: day.date,
        kind: day.kind,
        own: [day],
        starts: day.date,
        title: day.title ?? null,
      });
    }

    return groups;
  }, []);
}

/** Everything that isn't an ordinary day, in the year's order: the place's holidays and what the school added. */
export function listSpecialDays({
  calendar,
  ownDays,
}: {
  calendar: YearCalendar;
  ownDays: readonly OwnDay[];
}): DayGroup[] {
  const holidays = calendar.days.flatMap(({ date, holiday, kind }): DayGroup[] =>
    holiday && kind === "holiday"
      ? [{ ends: date, kind: "holiday", own: [], starts: date, title: holiday }]
      : [],
  );

  return [...holidays, ...groupOwnDays(ownDays)].toSorted((a, b) =>
    a.starts.localeCompare(b.starts),
  );
}
