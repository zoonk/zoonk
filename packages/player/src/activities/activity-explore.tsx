"use client";

import { getExploreExpected } from "@zoonk/core/library/activities/activity-expected";
import {
  type ActivityStepContent,
  type ExploreActivityContent,
} from "@zoonk/core/library/activities/activity-templates";
import { type PlayScore } from "@zoonk/core/library/instruments/play-score-contract";
import { type ActivityBadgeKind, isExploreBadge } from "./_components/activity-badge";
import { activityRenderers } from "./activity-registry";
import { BrowserCanvas, CanvasBoundary } from "./browser-canvas";

function toCanvasContent(content: ExploreActivityContent): ActivityStepContent {
  return { ...content, check: { kind: "choice", options: [], question: "" }, prompt: "" };
}

function noAnswer() {
  return null;
}

/** The chip an activity carries as a question, for the screen that explores it to show over its heading. */
export function exploreBadge(content: ExploreActivityContent): ActivityBadgeKind | null {
  const kind = activityRenderers[content.template].badge(toCanvasContent(content));
  return kind && isExploreBadge(kind) ? kind : null;
}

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
    <div className="flex w-full flex-col gap-2" data-slot="activity-explore">
      {/* The panel's tint is see-through, so on a reading screen's dotted paper it gets a plain ground. */}
      <div className="bg-background rounded-xl">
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
    </div>
  );
}
