"use client";

import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { ProgressChartPlaceholder } from "../_components/progress-chart-figure";
import { type ScoreTrendDataPoint } from "./score-chart";
import { scoreChartPlot } from "./score-chart-code";

/** It never waits behind a Suspense fallback: React keeps a fallback once shown for 300 ms at least. */
export function OnDemandScoreChartPlot({ dataPoints }: { dataPoints: ScoreTrendDataPoint[] }) {
  const plot = scoreChartPlot.useModule({ enabled: useIsMounted() });

  return plot ? <plot.ScoreChartPlot dataPoints={dataPoints} /> : <ProgressChartPlaceholder />;
}
