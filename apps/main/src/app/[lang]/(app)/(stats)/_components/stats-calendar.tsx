import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type ChartPointDetail } from "@zoonk/ui/components/chart-inspector";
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
import { type CSSPropertiesWithVariables } from "@zoonk/ui/lib/css-variables";
import { chunk } from "@zoonk/utils/chunk";
import {
  getContributionCalendarKeyboardStartDate,
  getContributionCalendarMonthDate,
  getContributionCalendarWeekKey,
} from "@zoonk/utils/contribution-calendar";
import { DAYS_PER_WEEK } from "@zoonk/utils/date";
import { formatIsoDate, formatWeekdayName } from "@zoonk/utils/date-format";
import { getExtracted } from "next-intl/server";

/** Each square sets `--shade`: a class for every shade would be in the stylesheet every page waits for. */
const COLOR_CLASSES = { energy: "bg-energy/(--shade)", success: "bg-success/(--shade)" };

type StatsCalendarColor = keyof typeof COLOR_CLASSES;

export type StatsCalendarDay = {
  date: Date;
  detail: ChartPointDetail;
  /** The color's opacity, or none on a day without a value. */
  shade: string | null;
};

export type StatsCalendarLegend = {
  description?: string;
  high: string;
  low: string;
  /** From the lightest to the darkest, with none for the empty square. */
  shades: readonly (string | null)[];
  title: string;
};

function shadeProps(color: StatsCalendarColor, shade: string | null) {
  if (shade === null) {
    return { className: "bg-surface-3" };
  }

  const style: CSSPropertiesWithVariables = { "--shade": shade };

  return { className: COLOR_CLASSES[color], style };
}

function StatsLegend({
  color,
  legend,
}: {
  color: StatsCalendarColor;
  legend: StatsCalendarLegend;
}) {
  return (
    <ContributionCalendarLegend aria-label={legend.title} aria-description={legend.description}>
      <ContributionCalendarLegendLabel>{legend.low}</ContributionCalendarLegendLabel>
      {legend.shades.map((shade) => (
        <ContributionCalendarLegendSwatch {...shadeProps(color, shade)} key={shade} />
      ))}
      <ContributionCalendarLegendLabel>{legend.high}</ContributionCalendarLegendLabel>
    </ContributionCalendarLegend>
  );
}

/**
 * One square a day, a legend, and the day's value on hover or with the arrow keys. Dates use
 * DailyProgress's date-only UTC convention, so a stored local date never shifts as it's formatted.
 */
export async function StatsCalendar({
  color,
  days,
  gridLabel,
  legend,
  titleId,
}: {
  color: StatsCalendarColor;
  days: readonly StatsCalendarDay[];
  gridLabel: string;
  legend: StatsCalendarLegend;
  titleId: string;
}) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  const formatMonth = (month: Date) => {
    const isoDate = month.toISOString().slice(0, "YYYY-MM-DD".length);
    return formatIsoDate({ isoDate, locale, role: "rowMonth", today: isoDate });
  };

  const keyboardStartDate = getContributionCalendarKeyboardStartDate({
    days: [...days],
    hasActivity: (day) => day.shade !== null,
  });

  const startIndex = days.findIndex((day) => day.date.getTime() === keyboardStartDate?.getTime());

  const weeks = chunk(
    days.map((day, index) => ({ ...day, index })),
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
          {...shadeProps(color, day.shade)}
          index={day.index}
          key={day.date.toISOString()}
        />
      ))}
    </ContributionCalendarWeek>
  ));

  return (
    <ContributionCalendar
      aria-labelledby={titleId}
      defaultIndex={Math.max(0, startIndex)}
      details={days.map((day) => day.detail)}
      recentOnPhone
      weeks={weeks.length}
    >
      <ContributionCalendarCaption>
        <ContributionCalendarTitle id={titleId}>
          <span className="max-sm:hidden">{t("Past 12 months")}</span>
          <span className="sm:hidden">
            {t({
              description:
                "Title over a calendar of days on a phone, which shows only its last 26 weeks.",
              message: "Past 6 months",
            })}
          </span>
        </ContributionCalendarTitle>

        <StatsLegend color={color} legend={legend} />
      </ContributionCalendarCaption>

      <StatsCalendarBody weekdays={weekdays}>
        <ContributionCalendarViewport>
          <ContributionCalendarContent>
            <ContributionCalendarGrid aria-label={gridLabel}>{weekNodes}</ContributionCalendarGrid>
          </ContributionCalendarContent>
        </ContributionCalendarViewport>
      </StatsCalendarBody>
    </ContributionCalendar>
  );
}

/**
 * Weeks start on Sunday, so Monday, Wednesday and Friday are named, as calendars of days usually do.
 * The days fit the width the weekday column leaves, the same while loading and loaded.
 */
function StatsCalendarBody({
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

export function StatsCalendarSkeleton() {
  return (
    <ContributionCalendar aria-hidden="true">
      <ContributionCalendarCaption>
        <Skeleton className="h-3.5 w-28" />
        <ContributionCalendarLegendSkeleton />
      </ContributionCalendarCaption>
      <StatsCalendarBody>
        <ContributionCalendarGridSkeleton />
      </StatsCalendarBody>
    </ContributionCalendar>
  );
}
