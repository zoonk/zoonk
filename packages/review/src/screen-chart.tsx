"use client";

import { type ChartVisual } from "@zoonk/core/library/steps/contract/step-contract";
import { PlainBars, isPlainChart } from "@zoonk/learn/visuals/plain-bars";
import { Suspense, lazy } from "react";

const DrawnChart = lazy(async () => {
  const { ChartVisualView } = await import("@zoonk/learn/visuals/chart-visual");
  return { default: ChartVisualView };
});

export function ScreenChart({ chart, isPlain }: { chart: ChartVisual; isPlain: boolean }) {
  return isPlain && isPlainChart(chart) ? (
    <PlainBars visual={chart} />
  ) : (
    <Suspense>
      <DrawnChart visual={chart} />
    </Suspense>
  );
}
