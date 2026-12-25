"use client";

import { getExploreExpected } from "@zoonk/core/library/activities/activity-expected";
import { type ExploreActivityContent } from "@zoonk/core/library/activities/activity-templates";
import { type PlayScore } from "@zoonk/core/library/instruments/play-score-contract";
import { type ActivityBadgeKind, isExploreBadge } from "./_components/activity-badge";
import { noAnswer, toCanvasContent } from "./_utils/explore-canvas";
import { activityRenderers } from "./activity-registry";
import { BrowserCanvas, CanvasBoundary } from "./browser-canvas";

/** The chip an activity carries as a question, for the screen that explores it to show over its heading. */
export function exploreBadge(content: ExploreActivityContent): ActivityBadgeKind | null {
  const kind = activityRenderers[content.template].badge(toCanvasContent(content));
  return kind && isExploreBadge(kind) ? kind : null;
}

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
