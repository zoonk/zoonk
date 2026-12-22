import { type LearningActivityDay } from "@zoonk/core/progress/get-learning-activity";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type ChartPointDetail } from "@zoonk/ui/components/chart-inspector";
import { formatDuration } from "@zoonk/utils/duration";
import { getExtracted } from "next-intl/server";
import { getProgressDayFormatter } from "../_components/progress-insight-date-label";
import { StatsCalendar, type StatsCalendarLegend } from "../_components/stats-calendar";
import { getActivityCalendarIntensity } from "./_utils/activity-calendar-intensity";

const ACTIVITY_CHART_TITLE_ID = "activity-chart-title";

/** Blue means studied, as everywhere in the app. */
const INTENSITY_CLASSES = [
  "bg-surface-3",
  "bg-success/25",
  "bg-success/45",
  "bg-success/70",
  "bg-success",
] as const;

/** Each day's shade, darker for more minutes than the other days. */
function getActivityDayClasses(days: LearningActivityDay[]): string[] {
  const maximumTimeSpentSeconds = Math.max(0, ...days.map((day) => day.timeSpentSeconds));

  return days.map((day) => {
    const intensity = getActivityCalendarIntensity({
      maximumTimeSpentSeconds,
      studied: day.lessonCompletions > 0,
      timeSpentSeconds: day.timeSpentSeconds,
    });

    return INTENSITY_CLASSES.at(intensity) ?? INTENSITY_CLASSES[0];
  });
}

/** Each day's shade and what its tooltip says, and the legend that reads the shades. */
async function getActivityDays(days: LearningActivityDay[]) {
  const [t, legend, locale] = await Promise.all([
    getExtracted(),
    getExtracted("activityLegend"),
    getAppLocale(),
  ]);

  const formatDay = getProgressDayFormatter({ locale, newest: days.at(-1)?.date });
  const classes = getActivityDayClasses(days);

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

  const shaded = days.map((day, index) => ({
    date: day.date,
    hasValue: day.lessonCompletions > 0,
    intensityClass: classes[index] ?? INTENSITY_CLASSES[0],
  }));

  const legendText: StatsCalendarLegend = {
    classes: INTENSITY_CLASSES.slice(1),
    high: legend({
      description: "[activity-legend] The dark end of a heatmap's legend: more activity.",
      message: "More",
    }),
    label: legend({
      description: "Legend of a heatmap, from the lightest to the darkest squares.",
      message: "Activity from less to more",
    }),
    low: legend({
      description: "[activity-legend] The light end of a heatmap's legend: less activity.",
      message: "Less",
    }),
    title: t({
      description:
        "[activity-legend] Names the legend of a calendar of the days the learner studied: a darker square means more minutes studied that day.",
      id: "activityLegendStudyTime",
      message: "Study time",
    }),
  };

  return {
    details: days.map((day): ChartPointDetail => [formatDay(day.date), formatStudy(day)]),
    gridLabel: t("Activity by day"),
    legend: legendText,
    shaded,
  };
}

/** A year of days, a column a week. */
export async function ActivityChart({ days }: { days: LearningActivityDay[] }) {
  const { details, gridLabel, legend, shaded } = await getActivityDays(days);

  return (
    <StatsCalendar
      days={shaded}
      details={details}
      gridLabel={gridLabel}
      legend={legend}
      titleId={ACTIVITY_CHART_TITLE_ID}
    />
  );
}
