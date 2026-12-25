import { type ScorePatternsData } from "@zoonk/core/progress/get-score-patterns";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { WEEKDAYS_FROM_MONDAY } from "@zoonk/utils/calendar-day";
import { formatWeekdayName } from "@zoonk/utils/date-format";
import { getExtracted, getFormatter } from "next-intl/server";

export async function getDayFinding(verdict: ScorePatternsData["dayVerdict"] | undefined) {
  const [t, locale, format] = await Promise.all([getExtracted(), getAppLocale(), getFormatter()]);

  const days =
    verdict?.kind === "best"
      ? WEEKDAYS_FROM_MONDAY.filter((weekday) =>
          verdict.best.some((day) => day.dayOfWeek === weekday),
        )
      : [];

  const title = days.length > 1 ? t("Best days") : t("Best day");

  if (days.length === 0) {
    return { days, title, value: verdict?.kind === "even" ? t("Similar scores") : null };
  }

  const names = days.map((weekday) => formatWeekdayName({ locale, weekday }));
  const shortNames = days.map((weekday) => formatWeekdayName({ locale, weekday, width: "short" }));

  return {
    days,
    names,
    title,
    value: format.list(shortNames, { style: "short", type: "conjunction" }),
  };
}
