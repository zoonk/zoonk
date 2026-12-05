import { type ScorePerformance } from "@zoonk/core/progress/score-performance";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { DEFAULT_PROGRESS_LOOKBACK_DAYS } from "@zoonk/utils/date-ranges";
import { formatMetricPercent, formatWholeNumber } from "@zoonk/utils/number";
import { CircleCheckIcon } from "lucide-react";
import { getExtracted, getFormatter } from "next-intl/server";
import { StatRow, StatRowMeter } from "../_components/stat-row";

const PERCENT = 100;

export async function ScoreStats({ performance }: { performance: ScorePerformance }) {
  const [t, format] = await Promise.all([getExtracted(), getFormatter()]);

  return (
    <StatRow
      mark={<CircleCheckIcon aria-hidden="true" className="text-success" />}
      title={t("{correct} of {total} right in the last {days} days", {
        correct: formatWholeNumber({ format, value: performance.correctAnswers }),
        days: String(DEFAULT_PROGRESS_LOOKBACK_DAYS),
        total: formatWholeNumber({ format, value: performance.totalAnswers }),
      })}
      value={formatMetricPercent({ format, value: performance.score })}
    >
      <StatRowMeter className="bg-success" share={performance.score / PERCENT} />
    </StatRow>
  );
}

export function ScoreStatsSkeleton() {
  return (
    <div aria-hidden="true">
      <StatRow
        mark={<Skeleton as="span" className="size-3.5 rounded-full" />}
        title={<Skeleton as="span" className="h-4 w-48 max-w-full" />}
        value={<Skeleton as="span" className="ml-auto h-4 w-8" />}
      >
        <StatRowMeter className="bg-success" share={null} />
      </StatRow>
    </div>
  );
}
