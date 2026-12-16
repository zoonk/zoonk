import { type ScorePerformance } from "@zoonk/core/progress/score-performance";
import { BigQuantity } from "@zoonk/ui/components/big-quantity";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { DEFAULT_PROGRESS_LOOKBACK_DAYS } from "@zoonk/utils/date-ranges";
import { formatMetricPercent, formatWholeNumber } from "@zoonk/utils/number";
import { getExtracted, getFormatter } from "next-intl/server";

export async function ScoreStats({ performance }: { performance: ScorePerformance }) {
  const [t, format] = await Promise.all([getExtracted(), getFormatter()]);

  return (
    <div className="flex flex-col gap-1">
      <BigQuantity>{formatMetricPercent({ format, value: performance.score })}</BigQuantity>
      <p className="text-muted-foreground text-sm">
        {t("{correct} of {total} right in the last {days} days", {
          correct: formatWholeNumber({ format, value: performance.correctAnswers }),
          days: String(DEFAULT_PROGRESS_LOOKBACK_DAYS),
          total: formatWholeNumber({ format, value: performance.totalAnswers }),
        })}
      </p>
    </div>
  );
}

export function ScoreStatsSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-1">
      <span className="text-readout">
        <Skeleton as="span" className="inline-block h-[1em] w-28 align-top" />
      </span>
      <Skeleton as="span" className="h-5 w-56 max-w-full" />
    </div>
  );
}
