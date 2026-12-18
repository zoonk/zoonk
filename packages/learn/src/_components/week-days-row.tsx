"use client";

import { isoDateToUtc } from "@zoonk/utils/date-format";
import { CalendarCheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { DetailsDrawer } from "./details-drawer";
import { ListRowIcon } from "./list-group";
import { PAGE_SECTION_TITLE_CLASS, PageSectionDetail, PageSectionHeader } from "./page";
import { SheetRow } from "./sheet-row";
import {
  type StudiedDay,
  WEEK_DAY_CLASS,
  WEEK_ROW_CLASS,
  WeekDayLetter,
  WeekDayRing,
} from "./week-row";

type Week = { days: readonly StudiedDay[]; today: string };

/** A week as seven small rings, closed on the days studied, with a dot under today. */
function WeekRings({ days, today }: Week) {
  return (
    <span
      aria-hidden="true"
      className="stacked:gap-1 flex max-w-full items-center gap-1.5"
      data-slot="week-rings"
    >
      {days.map((day) => (
        <span className="relative flex min-w-0 justify-center py-1.75" key={day.date}>
          <WeekDayRing
            className="aspect-square h-auto max-w-full"
            isToday={day.date === today}
            size="key"
            studied={day.studied}
          />
          {day.date === today && (
            <span
              className="bg-foreground absolute bottom-0 size-1 rounded-full"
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

/** The week in full, where there's room for it: a ring and a letter per day; pressed, it opens `children`. */
export function WeekDaysSection({ children, days, today }: Week & { children: React.ReactNode }) {
  const t = useExtracted();
  const daysThisWeek = useDaysThisWeek();
  const studied = days.filter((day) => day.studied).length;

  return (
    <DetailsDrawer
      label={
        <>
          <span className="sr-only">{daysThisWeek(days)}</span>
          <PageSectionHeader aria-hidden="true">
            <span className={PAGE_SECTION_TITLE_CLASS}>{t("This week")}</span>
            {studied > 0 && (
              <PageSectionDetail>
                {t("{count, plural, one {# day} other {# days}}", { count: studied })}
              </PageSectionDetail>
            )}
          </PageSectionHeader>
          <span aria-hidden="true" className={WEEK_ROW_CLASS}>
            {days.map((day) => (
              <span className={WEEK_DAY_CLASS} key={day.date}>
                <WeekDayRing isToday={day.date === today} studied={day.studied} />
                <WeekDayLetter date={isoDateToUtc(day.date)} isToday={day.date === today} />
              </span>
            ))}
          </span>
        </>
      }
      title={daysThisWeek(days)}
      trigger="section"
    >
      {children}
    </DetailsDrawer>
  );
}
