"use client";

import { QuestionPages } from "@zoonk/learn/_components/question-pages";
import { GrammarTipSteps } from "@zoonk/learn/language/grammar-tip/grammar-tip-steps";
import { LESSON_BODY_CLASS } from "@zoonk/learn/rich-text/rich-text-blocks";
import { useSpokenText } from "@zoonk/learn/rich-text/use-spoken-text";
import { LessonVisual } from "@zoonk/learn/visuals/lesson-visual";
import { cn } from "@zoonk/ui/lib/utils";
import { Suspense, use, useId } from "react";
import { ActivityBadge } from "../../activities/_components/activity-badge";
import { ActivityCanvasSkeleton } from "../../activities/_components/activity-canvas";
import { ActivityExplore, exploreBadge } from "../../activities/activity-explore";
import { PlayerReadScene } from "../../components/player-read-scene";
import {
  LessonStepPicture,
  useHasStepPicture,
  useIsExploredPictureLost,
} from "../_components/lesson-pictures";
import { LessonStepHeading, useTermHighlighter } from "../_components/lesson-step-text";
import { CornerIcon, MarkedText, hasExampleFrame } from "../_components/marked-text";
import { ExplainingScreenHelp } from "../controls/ask-buddy-offer";
import { DrawnExplanationView } from "../drawn/drawn-explanation";
import { AppliedFigures } from "./applied-figures-context";
import { ExampleLine } from "./example-line";
import { FigureBody } from "./figure-body";
import { type LessonStepViewProps, type StepOf } from "./lesson-step-view-props";

export function ExplanationStepView({ step }: LessonStepViewProps<StepOf<"explanation">>) {
  const { drawn } = step.content;

  return drawn ? (
    <DrawnExplanationView drawn={drawn} step={step} />
  ) : (
    <WrittenExplanation step={step} />
  );
}

function WrittenExplanation({ step }: { step: StepOf<"explanation"> }) {
  const { content, marks } = step;
  const cornerIcon = hasExampleFrame({ marks, text: content.text }) ? null : marks?.icon;
  const exploredPictureLost = useIsExploredPictureLost(step);
  const hasPicture = useHasStepPicture(step);
  const ideaId = useId();
  const spoken = useSpokenText();
  const highlighter = useTermHighlighter();
  const idea = content.title ? `${content.title}\n\n${content.text}` : content.text;
  const applied = use(AppliedFigures).find((item) => item.stepId === step.id);
  const explored = !applied && content.explore && !exploredPictureLost ? content.explore : null;
  const badge = explored ? exploreBadge(explored) : null;

  return (
    <PlayerReadScene className="gap-5 sm:gap-6">
      <QuestionPages
        fillsPage={hasPicture || [applied, content.visual, explored].some(Boolean)}
        support={
          <div className="flow-root w-full" data-slot="lesson-text">
            {cornerIcon && <CornerIcon className="-me-2 -mt-1 mb-2" icon={cornerIcon} />}
            {badge && (
              <div className="mb-3 empty:hidden">
                <ActivityBadge kind={badge} over={[content.title ?? "", content.text]} />
              </div>
            )}
            {content.title && <LessonStepHeading>{content.title}</LessonStepHeading>}
            {content.tip ? (
              <GrammarTipSteps tip={content.tip} />
            ) : (
              <MarkedText
                className={cn(LESSON_BODY_CLASS, highlighter)}
                marks={marks}
                text={content.text}
              />
            )}
          </div>
        }
      >
        {applied ? (
          <div className="order-first">
            <span hidden id={ideaId}>
              {spoken.blocks(idea)}
            </span>
            <Suspense fallback={<ActivityCanvasSkeleton />}>
              <FigureBody key={applied.changeId} content={applied.content} labelId={ideaId} />
            </Suspense>
          </div>
        ) : (
          <>
            <LessonStepPicture
              className={explored ? undefined : "order-first"}
              hero
              priority
              step={step}
            />
            <LessonVisual visual={content.visual} />
          </>
        )}
        {explored && (
          <>
            <span hidden id={ideaId}>
              {spoken.blocks(idea)}
            </span>
            <ActivityExplore content={explored} labelId={ideaId} score={step.score} />
          </>
        )}
        {content.exampleLineSlot && (
          <ExampleLine key={step.id} everyday={content.exampleLineSlot.line} stepId={step.id} />
        )}
        <ExplainingScreenHelp step={step} />
      </QuestionPages>
    </PlayerReadScene>
  );
}
