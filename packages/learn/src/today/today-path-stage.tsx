"use client";

import { type PathStage } from "@zoonk/core/plans/path-stage-contract";
import { type GoalNext } from "@zoonk/core/stops/goal-next-contract";
import { cn } from "@zoonk/ui/lib/utils";
import { PathStageBar } from "../_components/path-stage-bar";
import { usePathStageText } from "../_components/use-path-stage-text";
import { useCountOf } from "../_utils/count-of";
import { usePathStageName } from "../journey/path-stage-row";
import { findSetStop } from "../session/set-stops";

/** How far the learner got in the lesson that comes next, which the bar's ring shows. */
function getLessonShare(next: GoalNext): number {
  const stop =
    next.status === "study" ? findSetStop(next, ({ key }) => key === next.nextKey) : null;

  return stop?.kind === "lesson" ? stop.answeredShare : 0;
}

/** The stage of the plan the learner is in: its number, its count and a part per lesson. */
export function TodayPathStage({
  className,
  next,
  stage,
}: {
  className?: string;
  next: GoalNext;
  stage: PathStage;
}) {
  const countOf = useCountOf();
  const name = usePathStageName();
  const text = usePathStageText();

  return (
    <section className={cn("flex flex-col gap-2.5", className)} data-slot="today-path-stage">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-section">
          <span aria-hidden="true">{name(stage.number)}</span>
          <span className="sr-only">{text(stage)}</span>
        </h2>
        <span
          aria-hidden="true"
          className="text-muted-foreground shrink-0 font-mono text-xs tabular-nums"
        >
          {countOf(stage.lessonsDone, stage.lessonsTotal)}
        </span>
      </div>
      <PathStageBar share={getLessonShare(next)} stage={stage} />
    </section>
  );
}
