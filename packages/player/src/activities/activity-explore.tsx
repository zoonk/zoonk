"use client";

import { getExploreExpected } from "@zoonk/core/library/activities/activity-expected";
import { type ExploreActivityContent } from "@zoonk/core/library/activities/activity-templates";
import { type PlayScore } from "@zoonk/core/library/instruments/play-score-contract";
import { noAnswer, toCanvasContent } from "./_utils/explore-canvas";
import { BrowserCanvas, CanvasBoundary } from "./browser-canvas";

/** The panel's tint is see-through, so on a reading screen's dotted paper it gets a plain ground. */
export function ActivityExplore({
  content,
  fallback,
  labelId,
  score,
}: {
  content: ExploreActivityContent;
  fallback?: React.ReactNode;
  labelId: string;
  score?: PlayScore;
}) {
  return (
    <div className="bg-background w-full rounded-xl" data-slot="activity-explore">
      <CanvasBoundary fallback={fallback}>
        <BrowserCanvas
          answer={null}
          content={toCanvasContent(content)}
          expected={getExploreExpected(content)}
          labelId={labelId}
          onAnswerChange={noAnswer}
          phase="explore"
          score={score}
        />
      </CanvasBoundary>
    </div>
  );
}
