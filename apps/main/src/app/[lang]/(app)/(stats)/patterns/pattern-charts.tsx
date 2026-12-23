import { type ScorePatternsData } from "@zoonk/core/progress/get-score-patterns";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { WEEKDAYS_FROM_MONDAY } from "@zoonk/utils/calendar-day";
import { getExtracted } from "next-intl/server";
import { getScoreWeekdayLabel, getScoreWeekdayShortLabel } from "./_utils/weekday";
import { PatternChart } from "./pattern-chart";

export async function WeekPatterns({
  patterns,
  verdict,
}: {
  patterns: ScorePatternsData["weekdays"];
  verdict: ScorePatternsData["dayVerdict"];
}) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  const best = verdict.kind === "best" ? verdict.best : [];

  const columns = WEEKDAYS_FROM_MONDAY.flatMap((weekday) =>
    patterns.filter((pattern) => pattern.dayOfWeek === weekday),
  ).map((pattern) => ({
    best: best.some((day) => day.dayOfWeek === pattern.dayOfWeek),
    id: `week-patterns-${pattern.dayOfWeek}`,
    name: getScoreWeekdayLabel({ dayOfWeek: pattern.dayOfWeek, locale }),
    pattern,
    shortName: getScoreWeekdayShortLabel({ dayOfWeek: pattern.dayOfWeek, locale }),
  }));

  return (
    <PatternChart
      bestLabel={t("Best day")}
      columns={columns}
      detail={t({
        description:
          "Says what a chart's bars measure and over how long: the share of answers right in the past 90 days.",
        message: "% right · 90 days",
      })}
      id="week-patterns"
      title={t("By day")}
    />
  );
}
