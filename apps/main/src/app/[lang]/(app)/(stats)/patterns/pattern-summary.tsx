import { getAppLocale } from "@/i18n/locale";
import { type ScorePatternsData } from "@zoonk/core/progress/get-score-patterns";
import { getScoreWeekdayLabel } from "./_utils/weekday";

export async function getBestDayName(
  verdict: ScorePatternsData["dayVerdict"],
): Promise<string | null> {
  if (verdict.kind !== "best") {
    return null;
  }

  const locale = await getAppLocale();
  return getScoreWeekdayLabel({ dayOfWeek: verdict.best.dayOfWeek, locale });
}
