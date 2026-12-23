import { cn } from "@zoonk/ui/lib/utils";
import { addIsoDays, daysBetweenIsoDays } from "@zoonk/utils/calendar-day";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";

export type DayCellState = "ahead" | "away" | "here" | "late" | "notTaken";

export type DayCell = { date: string; state: DayCellState };

const CELL_CLASS: Record<DayCellState, string> = {
  ahead: "bg-surface-3",
  away: "bg-foreground",
  here: "bg-success/30",
  late: "ring-foreground ring-[1.5px] ring-inset",
  notTaken: "ring-input ring-1 ring-inset",
};

function getWeekday(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

/** Days as squares, a week to a column and a weekday to a row, with only the weekdays there are. */
export function DayCells({
  days,
  firstWeekday,
}: {
  days: readonly DayCell[];
  firstWeekday: number;
}) {
  const [first] = days;

  if (!first) {
    return null;
  }

  const placeOf = (date: string) =>
    (getWeekday(date) - firstWeekday + DAYS_PER_WEEK) % DAYS_PER_WEEK;

  const rows = [...new Set(days.map(({ date }) => placeOf(date)))].toSorted((a, b) => a - b);
  const start = addIsoDays({ day: first.date, days: -placeOf(first.date) });

  return (
    <span
      aria-hidden="true"
      className="grid w-fit max-w-full auto-cols-[minmax(0,0.875rem)] grid-flow-col gap-[3px]"
      data-slot="day-cells"
    >
      {days.map(({ date, state }) => (
        <span
          className={cn(
            "rounded-meter aspect-square w-full forced-color-adjust-none",
            CELL_CLASS[state],
          )}
          key={date}
          style={{
            gridColumn:
              Math.floor(daysBetweenIsoDays({ from: start, to: date }) / DAYS_PER_WEEK) + 1,
            gridRow: rows.indexOf(placeOf(date)) + 1,
          }}
        />
      ))}
    </span>
  );
}
