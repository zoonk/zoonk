"use client";

import { type LessonVisual as LessonVisualData } from "@zoonk/core/library/steps/contract/step-contract";
import { ChartVisualView } from "./chart-visual";
import { MapVisualView } from "./map-visual";
import { PlotVisualView } from "./plot-visual";
import { TimelineVisualView } from "./timeline-visual";

export function LessonVisual({
  className,
  compact = false,
  visual,
}: {
  className?: string;
  /** In a question, a map keeps its legend beside it when it fits, so the options stay in view. */
  compact?: boolean;
  visual: LessonVisualData | null | undefined;
}) {
  if (!visual) {
    return null;
  }

  if (visual.kind === "chart") {
    return <ChartVisualView className={className} visual={visual} />;
  }

  if (visual.kind === "plot") {
    return <PlotVisualView className={className} visual={visual} />;
  }

  if (visual.kind === "map") {
    return <MapVisualView className={className} compact={compact} visual={visual} />;
  }

  return <TimelineVisualView className={className} visual={visual} />;
}
