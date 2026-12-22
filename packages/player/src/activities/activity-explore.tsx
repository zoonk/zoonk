"use client";

import { getExploreExpected } from "@zoonk/core/library/activities/activity-expected";
import { type ExploreActivityContent } from "@zoonk/core/library/activities/activity-templates";
import { type ActivityBadgeKind, isExploreBadge } from "./_components/activity-badge";
import { ExplorePanel } from "./_components/explore-panel";
import { noAnswer, toCanvasContent } from "./_utils/explore-canvas";
import { activityRenderers } from "./activity-registry";
import { BrowserCanvas, CanvasBoundary } from "./browser-canvas";

/** The chip an activity carries as a question, for the screen that explores it to show over its heading. */
export function exploreBadge(content: ExploreActivityContent): ActivityBadgeKind | null {
  const kind = activityRenderers[content.template].badge(toCanvasContent(content));
  return kind && isExploreBadge(kind) ? kind : null;
}

export function ActivityExplore({
  content,
  fallback,
  labelId,
}: {
  content: ExploreActivityContent;
  fallback?: React.ReactNode;
  labelId: string;
}) {
  return (
    <ExplorePanel>
      <CanvasBoundary fallback={fallback}>
        <BrowserCanvas
          answer={null}
          content={toCanvasContent(content)}
          expected={getExploreExpected(content)}
          labelId={labelId}
          onAnswerChange={noAnswer}
          phase="explore"
        />
      </CanvasBoundary>
    </ExplorePanel>
  );
}
