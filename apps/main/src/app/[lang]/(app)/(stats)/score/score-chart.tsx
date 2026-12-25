import { type ScorePerformance } from "@zoonk/core/progress/score-performance";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { getExtracted } from "next-intl/server";
import { OnDemandScoreChartPlot } from "./on-demand-score-chart-plot";
import { ScoreChartFigure } from "./score-chart-figure";

export type ScoreTrendDataPoint = ScorePerformance & { date: Date; label: string };

export async function ScoreChart({
  dataPoints,
  performance,
}: {
  dataPoints: ScoreTrendDataPoint[];
  performance: ScorePerformance;
}) {
  if (dataPoints.length < 2) {
    const t = await getExtracted();

    return (
      <p className="text-muted-foreground text-sm">
        {t("Your trend shows after two weeks of study")}
      </p>
    );
  }

  return (
    <ScoreChartFigure dataPoints={dataPoints} performance={performance}>
      <OnDemandScoreChartPlot dataPoints={dataPoints} />
    </ScoreChartFigure>
  );
}

export function ScoreChartSkeleton() {
  return <Skeleton aria-hidden="true" className="h-55 w-full rounded-lg" />;
}
