import { getProgressLearningTimeLabel } from "@/components/progress/progress-learning-time-label";
import { type LearningActivityData } from "@zoonk/core/progress/get-learning-activity";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { getExtracted } from "next-intl/server";

export async function DaysStudied({ days }: { days: number }) {
  const t = await getExtracted();

  return (
    <BigQuantity className="text-4xl">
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
  const t = await getExtracted();
  const time = await getProgressLearningTimeLabel({ totalSeconds: activity.totalLearningSeconds });

  return (
    <p className="flex flex-wrap gap-x-10 gap-y-2 border-t pt-6">
      <BigQuantity className="text-3xl">
        {t("{count, plural, one {# lesson} other {# lessons}}", {
          count: activity.totalLessonCompletions,
        })}
      </BigQuantity>
      <BigQuantity className="text-3xl">{time}</BigQuantity>
    </p>
  );
}
