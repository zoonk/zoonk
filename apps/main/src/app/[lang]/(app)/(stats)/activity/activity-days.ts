import { type LearningActivityDay } from "@zoonk/core/progress/get-learning-activity";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { formatDuration } from "@zoonk/utils/duration";
import { getExtracted } from "next-intl/server";
import { getProgressDayFormatter } from "../_components/progress-insight-date-label";
import { type StatsCalendarDay } from "../_components/stats-calendar";
import { getActivityCalendarIntensity } from "./_utils/activity-calendar-intensity";

const STUDIED_SHADES = ["25%", "45%", "70%", "100%"];

function getActivityShades(days: LearningActivityDay[]): (string | null)[] {
  const maximumTimeSpentSeconds = Math.max(0, ...days.map((day) => day.timeSpentSeconds));

  return days.map((day) => {
    const intensity = getActivityCalendarIntensity({
      maximumTimeSpentSeconds,
      studied: day.lessonCompletions > 0,
      timeSpentSeconds: day.timeSpentSeconds,
    });

    return STUDIED_SHADES[intensity - 1] ?? null;
  });
}

export async function getActivityDays(days: LearningActivityDay[]) {
  const [t, legend, locale] = await Promise.all([
    getExtracted(),
    getExtracted("activityLegend"),
    getAppLocale(),
  ]);

  const formatDay = getProgressDayFormatter({ locale, newest: days.at(-1)?.date });
  const shades = getActivityShades(days);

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

  return {
    days: days.map((day, index): StatsCalendarDay => ({
      date: day.date,
      detail: [formatDay(day.date), formatStudy(day)],
      shade: shades[index] ?? null,
    })),
    gridLabel: t("Activity by day"),
    legend: {
      description: legend({
        description: "Legend of a heatmap, from the lightest to the darkest squares.",
        message: "Activity from less to more",
      }),
      high: legend({
        description: "[activity-legend] The dark end of a heatmap's legend: more activity.",
        message: "More",
      }),
      low: legend({
        description: "[activity-legend] The light end of a heatmap's legend: less activity.",
        message: "Less",
      }),
      shades: STUDIED_SHADES,
      title: t({
        description:
          "[activity-legend] Names the legend of a calendar of the days the learner studied: a darker square means more minutes studied that day.",
        id: "activityLegendStudyTime",
        message: "Study time",
      }),
    },
  };
}
