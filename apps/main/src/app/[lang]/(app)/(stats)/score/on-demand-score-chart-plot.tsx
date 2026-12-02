"use client";

import { useSyncExternalStore } from "react";
import { ProgressChartPlaceholder } from "../_components/progress-chart-figure";
import { type SerializedScoreDataPoint } from "./score-chart";
import { scoreChartPlot } from "./score-chart-code";

function unsubscribe() {
  return null;
}

function subscribe() {
  return unsubscribe;
}

/** False on the server and while hydrating, so the plot's code loads in the browser. */
function useHydrated() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}

/** It never waits behind a Suspense fallback: React keeps a fallback once shown for 300 ms at least. */
export function OnDemandScoreChartPlot({ dataPoints }: { dataPoints: SerializedScoreDataPoint[] }) {
  const plot = scoreChartPlot.useModule({ enabled: useHydrated() });

  return plot ? <plot.ScoreChartPlot dataPoints={dataPoints} /> : <ProgressChartPlaceholder />;
}
