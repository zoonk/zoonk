"use client";

import { LessonSummaryIdeas } from "@zoonk/learn/_components/lesson-summary-ideas";
import { useExtracted } from "next-intl";
import { PlayerReadScene } from "../../components/player-read-scene";
import { type LessonStepViewProps, type StepOf } from "./lesson-step-view-props";

export function SummaryStepView({ step }: LessonStepViewProps<StepOf<"summary">>) {
  const t = useExtracted();
  const { ideas } = step.content;

  return (
    <PlayerReadScene className="gap-5 sm:gap-6">
      <div className="flex flex-col gap-1">
        <h2 className="text-title" data-slot="lesson-summary-title">
          {t("Summary")}
        </h2>
        <p className="text-muted-foreground text-base">
          {t(
            "{count, plural, one {# idea to take from this lesson} other {# ideas to take from this lesson}}",
            { count: ideas.length },
          )}
        </p>
      </div>

      <LessonSummaryIdeas ideas={ideas.map((idea) => idea.text)} />
    </PlayerReadScene>
  );
}
