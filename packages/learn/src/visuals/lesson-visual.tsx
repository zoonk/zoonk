"use client";

import {
  type LessonVisual as LessonVisualData,
  type MapVisual,
} from "@zoonk/core/library/steps/contract/step-contract";
import { use } from "react";
import { useBaseMap } from "../maps/base-map-store";
import { preloadMapVisual } from "../maps/preload-map-visual";
import { ChartVisualView } from "./chart-visual";
import { PlainBars, isPlainChart } from "./plain-bars";
import { PlotVisualView } from "./plot-visual";
import { TimelineVisualView } from "./timeline-visual";

function LessonMap({
  className,
  compact,
  visual,
}: {
  className?: string;
  compact: boolean;
  visual: MapVisual;
}) {
  const renderer = preloadMapVisual();
  const drawing = useBaseMap(visual.baseMapId);
  const { MapVisualView } = use(renderer);

  return (
    <MapVisualView className={className} compact={compact} drawing={drawing} visual={visual} />
  );
}

export function LessonVisual({
  className,
  compact = false,
  isPlain = false,
  visual,
}: {
  className?: string;
  compact?: boolean;
  /** On a company's page, whose screen says in one line what its bars mean. */
  isPlain?: boolean;
  visual: LessonVisualData | null | undefined;
}) {
  if (!visual) {
    return null;
  }

  if (visual.kind === "chart" && isPlain && isPlainChart(visual)) {
    return <PlainBars className={className} visual={visual} />;
  }

  if (visual.kind === "chart") {
    return <ChartVisualView className={className} visual={visual} />;
  }

  if (visual.kind === "plot") {
    return <PlotVisualView className={className} visual={visual} />;
  }

  if (visual.kind === "map") {
    return <LessonMap className={className} compact={compact} visual={visual} />;
  }

  return <TimelineVisualView className={className} visual={visual} />;
}
