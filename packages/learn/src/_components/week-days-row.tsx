"use client";

import { isoDateToUtc } from "@zoonk/utils/date-format";
import { useExtracted } from "next-intl";
import { DetailsDrawer } from "./details-drawer";
import { PAGE_SECTION_TITLE_CLASS, PageSectionDetail, PageSectionHeader } from "./page";
import {
  type StudiedDay,
  WEEK_DAY_CLASS,
  WEEK_ROW_CLASS,
  WeekDayLetter,
  WeekDayRing,
} from "./week-row";

type Week = { days: readonly StudiedDay[]; today: string };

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
