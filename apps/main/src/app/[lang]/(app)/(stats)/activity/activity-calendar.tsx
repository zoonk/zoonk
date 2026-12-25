import { type LearningActivityDay } from "@zoonk/core/progress/get-learning-activity";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import {
  ContributionCalendar,
  ContributionCalendarCaption,
  ContributionCalendarContent,
  ContributionCalendarDay,
  ContributionCalendarGrid,
  ContributionCalendarGridSkeleton,
  ContributionCalendarLegend,
  ContributionCalendarLegendLabel,
  ContributionCalendarLegendSkeleton,
  ContributionCalendarLegendSwatch,
  ContributionCalendarPeriod,
  ContributionCalendarTitle,
  ContributionCalendarViewport,
  ContributionCalendarWeek,
} from "@zoonk/ui/components/contribution-calendar";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { toIsoDay } from "@zoonk/utils/calendar-day";
import { chunk } from "@zoonk/utils/chunk";
import {
  getContributionCalendarKeyboardStartDate,
  getContributionCalendarMonthDate,
  getContributionCalendarWeekKey,
} from "@zoonk/utils/contribution-calendar";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { formatIsoDate, formatWeekdayName } from "@zoonk/utils/date-format";
import { getExtracted } from "next-intl/server";
import { getActivityDays } from "./activity-days";

const TITLE_ID = "activity-chart-title";

/** What each shade of a day means, from the lightest to the darkest. */
function ActivityLegend({
  legend,
}: {
  legend: Awaited<ReturnType<typeof getActivityDays>>["legend"];
}) {
  return (
    <ContributionCalendarLegend aria-label={legend.title} aria-description={legend.label}>
      <ContributionCalendarLegendLabel>{legend.low}</ContributionCalendarLegendLabel>
      {legend.classes.map((swatch) => (
        <ContributionCalendarLegendSwatch className={swatch} key={swatch} />
      ))}
      <ContributionCalendarLegendLabel>{legend.high}</ContributionCalendarLegendLabel>
    </ContributionCalendarLegend>
  );
}

/**
 * One square a day, a legend, and the day's value on hover or with the arrow keys. Dates use
 * DailyProgress's date-only UTC convention, so a stored local date never shifts as it's formatted.
 */
export async function ActivityCalendar({ days }: { days: LearningActivityDay[] }) {
  const { details, gridLabel, legend, shaded } = await getActivityDays(days);
  const t = await getExtracted();
  const locale = await getAppLocale();

  const formatMonth = (month: Date) => {
    const isoDate = toIsoDay(month);
    return formatIsoDate({ isoDate, locale, role: "rowMonth", today: isoDate });
  };

  const keyboardStartDate = getContributionCalendarKeyboardStartDate({
    days: shaded,
    hasActivity: (day) => day.hasValue,
  });

  const startIndex = shaded.findIndex((day) => day.date.getTime() === keyboardStartDate?.getTime());

  const weeks = chunk(
    shaded.map((day, index) => ({ ...day, index })),
    DAYS_PER_WEEK,
  ).map((week) => {
    const monthDate = getContributionCalendarMonthDate(week);

    return {
      days: week,
      key: getContributionCalendarWeekKey(week),
      periodLabel: monthDate ? formatMonth(monthDate) : null,
    };
  });

  const weekdays = Array.from({ length: DAYS_PER_WEEK }, (_, weekday) => ({
    label: weekday % 2 === 1 ? formatWeekdayName({ locale, weekday, width: "short" }) : "",
    weekday,
  }));

  const weekNodes = weeks.map((week) => (
    <ContributionCalendarWeek key={week.key}>
      {week.periodLabel && (
        <ContributionCalendarPeriod>{week.periodLabel}</ContributionCalendarPeriod>
      )}
      {week.days.map((day) => (
        <ContributionCalendarDay
          className={day.intensityClass}
          index={day.index}
          key={day.date.toISOString()}
        />
      ))}
    </ContributionCalendarWeek>
  ));

  return (
    <ContributionCalendar
      aria-labelledby={TITLE_ID}
      defaultIndex={Math.max(0, startIndex)}
      details={details}
      recentOnPhone
      weeks={weeks.length}
    >
      <ContributionCalendarCaption>
        <ContributionCalendarTitle id={TITLE_ID}>
          <span className="max-sm:hidden">{t("Past 12 months")}</span>
          <span className="sm:hidden">
            {t({
              description:
                "Title over a calendar of days on a phone, which shows only its last 26 weeks.",
              message: "Past 6 months",
            })}
          </span>
        </ContributionCalendarTitle>

        <ActivityLegend legend={legend} />
      </ContributionCalendarCaption>

      <ActivityCalendarBody weekdays={weekdays}>
        <ContributionCalendarViewport>
          <ContributionCalendarContent>
            <ContributionCalendarGrid aria-label={gridLabel}>{weekNodes}</ContributionCalendarGrid>
          </ContributionCalendarContent>
        </ContributionCalendarViewport>
      </ActivityCalendarBody>
    </ContributionCalendar>
  );
}

/**
 * Weeks start on Sunday, so Monday, Wednesday and Friday are named, as calendars of days usually do.
 * The days fit the width the weekday column leaves, the same while loading and loaded.
 */
function ActivityCalendarBody({
  children,
  weekdays,
}: {
  children: React.ReactNode;
  weekdays?: { label: string; weekday: number }[];
}) {
  return (
    <div className="flex min-w-0 gap-2">
      <div
        aria-hidden="true"
        className="text-faint text-2xs grid min-w-7 shrink-0 grid-rows-7 items-center pt-5 pb-1 font-mono leading-none whitespace-nowrap"
      >
        {weekdays?.map((day) => (
          <span key={day.weekday}>{day.label}</span>
        ))}
      </div>

      <div className="@container/calendar min-w-0 flex-1">{children}</div>
    </div>
  );
}

export function ActivityCalendarSkeleton() {
  return (
    <ContributionCalendar aria-hidden="true">
      <ContributionCalendarCaption>
        <Skeleton className="h-3.5 w-28" />
        <ContributionCalendarLegendSkeleton />
      </ContributionCalendarCaption>
      <ActivityCalendarBody>
        <ContributionCalendarGridSkeleton />
      </ActivityCalendarBody>
    </ContributionCalendar>
  );
}
