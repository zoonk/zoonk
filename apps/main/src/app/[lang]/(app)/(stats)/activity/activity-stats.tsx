import { type LearningActivityData } from "@zoonk/core/progress/get-learning-activity";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { formatDuration } from "@zoonk/utils/duration";
import { getExtracted } from "next-intl/server";

export async function DaysStudied({ days }: { days: number }) {
  const t = await getExtracted();

  return (
    <BigQuantity>
      {t("{count, plural, one {# day studied} other {# days studied}}", { count: days })}
    </BigQuantity>
  );
}

/** What the studied days add up to, under their calendar. */
export async function ActivityTotals({
  activity,
}: {
  activity: Pick<LearningActivityData, "totalLearningSeconds" | "totalLessonCompletions">;
}) {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  return (
    <p className="flex flex-wrap gap-x-10 gap-y-2 border-t pt-6">
      <BigQuantity className="text-3xl">
        {t("{count, plural, one {# lesson} other {# lessons}}", {
          count: activity.totalLessonCompletions,
        })}
      </BigQuantity>
      <BigQuantity className="text-3xl">
        {formatDuration({ locale, totalSeconds: activity.totalLearningSeconds })}
      </BigQuantity>
    </p>
  );
}
