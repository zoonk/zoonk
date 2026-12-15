"use client";

import dynamic from "next/dynamic";
import { importScoreChartPlot, preloadScoreChart } from "./score-chart-code";

function NoPlot() {
  return null;
}

/** Rendering a dynamic import on the server makes Next's HTML fetch its code, so Score has it by hydration. */
const ScoreChartCodeHint = dynamic(
  () =>
    importScoreChartPlot(() => import("./score-chart-plot")).then(
      () => NoPlot,
      () => NoPlot,
    ),
  { loading: NoPlot },
);

export function ScoreChartPreload() {
  // During render, not in an effect: the page's first frame already has the chart's code coming.
  if ("window" in globalThis) {
    preloadScoreChart();
  }

  return <ScoreChartCodeHint />;
}
