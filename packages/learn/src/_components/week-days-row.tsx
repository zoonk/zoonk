"use client";

import { CalendarCheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { ListRowIcon } from "./list-group";
import { SheetRow } from "./sheet-row";
import { type StudiedDay, WeekDayLetter, WeekDayRing } from "./week-row";

type Week = { days: readonly StudiedDay[]; today: string };

/** A week as seven small rings, closed on the days studied, with a dot under today. */
function WeekRings({ days, today }: Week) {
  return (
    <span
      aria-hidden="true"
      className="stacked:gap-x-1 grid max-w-full grid-cols-7 justify-items-center gap-x-1.5 gap-y-0.5 pb-1.5"
      data-slot="week-rings"
    >
      {days.map((day) => (
        <WeekDayLetter date={new Date(day.date)} isToday={day.date === today} key={day.date} />
      ))}
      {days.map((day) => (
        <span className="relative flex w-full max-w-3.5 min-w-0" key={day.date}>
          <WeekDayRing
            className="aspect-square h-auto max-w-full"
            isToday={day.date === today}
            size="key"
            studied={day.studied}
          />
          {day.date === today && (
            <span
              className="bg-foreground absolute top-full left-1/2 mt-0.75 size-0.75 -translate-x-1/2 rounded-full"
              data-slot="week-rings-today"
            />
          )}
        </span>
      ))}
    </span>
  );
}

/** "3 days this week"; a week with none yet has no count to show. */
export function useDaysThisWeek() {
  const t = useExtracted();

  return (days: readonly StudiedDay[]): string => {
    const count = days.filter((day) => day.studied).length;

    return count === 0
      ? t("This week")
      : t({
          description: "How many days of this week the learner studied on so far.",
          message: "{count, plural, one {# day this week} other {# days this week}}",
          values: { count },
        });
  };
}

/** How many days the learner studied this week, with the week as rings; `children` is its sheet. */
export function WeekDaysRow({ children, days, today }: Week & { children: React.ReactNode }) {
  const daysThisWeek = useDaysThisWeek();

  return (
    <SheetRow
      icon={
        <ListRowIcon>
          <CalendarCheckIcon />
        </ListRowIcon>
      }
      title={daysThisWeek(days)}
      trailing={<WeekRings days={days} today={today} />}
    >
      {children}
    </SheetRow>
  );
}
