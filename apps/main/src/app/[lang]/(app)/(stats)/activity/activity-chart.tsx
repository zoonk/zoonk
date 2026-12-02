import { getAppLocale } from "@/i18n/locale";
import { type LearningActivityDay } from "@zoonk/core/progress/get-learning-activity";
import { type ChartPointDetail } from "@zoonk/ui/components/chart-inspector";
import {
  WeekGrid,
  WeekGridDay,
  WeekGridHead,
  WeekGridWeek,
  WeekGridWeeks,
} from "@zoonk/ui/components/week-grid";
import {
  CONTRIBUTION_CALENDAR_DAYS_PER_WEEK,
  getContributionCalendarWeekKey,
  groupContributionCalendarDaysByWeek,
} from "@zoonk/utils/contribution-calendar";
import { formatIsoDate, formatWeekdayName } from "@zoonk/utils/date-format";
import { formatDuration } from "@zoonk/utils/duration";
import { getExtracted } from "next-intl/server";
import { getProgressDayFormatter } from "../_components/progress-insight-date-label";
import {
  StatsCalendar,
  type StatsCalendarLegend,
  StatsLegend,
} from "../_components/stats-calendar";
import { getActivityCalendarIntensity } from "./_utils/activity-calendar-intensity";

const ACTIVITY_CHART_TITLE_ID = "activity-chart-title";
const ISO_DAY_LENGTH = "YYYY-MM-DD".length;

/** A month reads at the page's size; three months keep the row's, so the page doesn't scroll for it. */
const PAGE_SIZE_WEEKS = 6;

/** Blue means studied, as everywhere in the app. */
const INTENSITY_CLASSES = [
  "bg-surface-3",
  "bg-success/25",
  "bg-success/45",
  "bg-success/70",
  "bg-success",
] as const;

/** Each day's shade and what its tooltip says, and the legend that reads the shades. */
async function getActivityDays(days: LearningActivityDay[]) {
  const [t, legend, locale] = await Promise.all([
    getExtracted(),
    getExtracted("activityLegend"),
    getAppLocale(),
  ]);

  const formatDay = getProgressDayFormatter({ locale, newest: days.at(-1)?.date });
  const maximumTimeSpentSeconds = Math.max(0, ...days.map((day) => day.timeSpentSeconds));

  const formatStudy = (day: LearningActivityDay): string => {
    if (day.lessonCompletions === 0) {
      return t("No study");
    }

    const time =
      day.timeSpentSeconds > 0
        ? formatDuration({ locale, totalSeconds: day.timeSpentSeconds })
        : undefined;

    const lessons = t("{count, plural, one {# lesson} other {# lessons}}", {
      count: day.lessonCompletions,
    });

    return [time, lessons].filter(Boolean).join(" · ");
  };

  const shaded = days.map((day) => {
    const intensity = getActivityCalendarIntensity({
      maximumTimeSpentSeconds,
      studied: day.lessonCompletions > 0,
      timeSpentSeconds: day.timeSpentSeconds,
    });

    return {
      date: day.date,
      hasValue: day.lessonCompletions > 0,
      intensityClass: INTENSITY_CLASSES.at(intensity) ?? INTENSITY_CLASSES[0],
    };
  });

  const legendText: StatsCalendarLegend = {
    classes: INTENSITY_CLASSES,
    high: legend({
      description: "The dark end of a heatmap's legend: more activity.",
      message: "More",
    }),
    label: legend({
      description: "Legend of a heatmap, from the lightest to the darkest squares.",
      message: "Activity from less to more",
    }),
    low: legend({
      description: "The light end of a heatmap's legend: less activity.",
      message: "Less",
    }),
    title: t({
      description:
        "Names the legend of a calendar of study days: a darker square means more minutes studied that day.",
      id: "activityLegendStudyTime",
      message: "Study time",
    }),
  };

  return {
    details: days.map((day): ChartPointDetail => [formatDay(day.date), formatStudy(day)]),
    gridLabel: t("Activity by day"),
    legend: legendText,
    locale,
    shaded,
  };
}

/** A year of days, a column a week. */
export async function ActivityChart({
  days,
  recentOnPhone,
  title,
  titleHidden,
  titleId = ACTIVITY_CHART_TITLE_ID,
}: {
  days: LearningActivityDay[];
  recentOnPhone?: boolean;
  title?: string;
  titleHidden?: boolean;
  titleId?: string;
}) {
  const { details, gridLabel, legend, shaded } = await getActivityDays(days);

  return (
    <StatsCalendar
      days={shaded}
      details={details}
      gridLabel={gridLabel}
      legend={legend}
      recentOnPhone={recentOnPhone}
      title={title}
      titleHidden={titleHidden}
      titleId={titleId}
    />
  );
}

/**
 * A month or three as a row a week, its first date at the row's start, today outlined; no wider
 * than a phone, so a day stays about square. The days start on a Sunday, as the year's do.
 */
export async function ActivityWeeks({
  days,
  label,
}: {
  days: LearningActivityDay[];
  label: string;
}) {
  const { details, gridLabel, legend, locale, shaded } = await getActivityDays(days);
  const latest = shaded.findLastIndex((day) => day.hasValue);

  const weeks = groupContributionCalendarDaysByWeek(
    shaded.map((day, index) => ({ ...day, index })),
  );

  const formatWeek = (date: Date) =>
    formatIsoDate({
      isoDate: date.toISOString().slice(0, ISO_DAY_LENGTH),
      locale,
      role: "row",
      today: "",
      year: "never",
    });

  return (
    <div className="flex max-w-md flex-col gap-3">
      <WeekGrid
        aria-label={label}
        defaultIndex={latest === -1 ? Math.max(0, shaded.length - 1) : latest}
        details={details}
        size={weeks.length < PAGE_SIZE_WEEKS ? "page" : "row"}
      >
        <WeekGridHead>
          {Array.from({ length: CONTRIBUTION_CALENDAR_DAYS_PER_WEEK }, (_, weekday) => (
            <span key={weekday}>{formatWeekdayName({ locale, weekday, width: "narrow" })}</span>
          ))}
        </WeekGridHead>

        <WeekGridWeeks aria-label={gridLabel}>
          {weeks.map((week) => (
            <WeekGridWeek
              key={getContributionCalendarWeekKey(week)}
              label={week[0] ? formatWeek(week[0].date) : ""}
            >
              {week.map((day) => (
                <WeekGridDay
                  className={day.intensityClass}
                  index={day.index}
                  key={day.date.toISOString()}
                  today={day.index === shaded.length - 1}
                />
              ))}
            </WeekGridWeek>
          ))}
        </WeekGridWeeks>
      </WeekGrid>

      <StatsLegend legend={legend} />
    </div>
  );
}
