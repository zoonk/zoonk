"use client";

import { QuestionPages } from "@zoonk/learn/_components/question-pages";
import { QuestionTitle } from "@zoonk/learn/_components/question-title";
import { GrammarTipSteps } from "@zoonk/learn/language/grammar-tip/grammar-tip-steps";
import { LESSON_BODY_CLASS, RichTextBlocks } from "@zoonk/learn/rich-text/rich-text-blocks";
import { splitAtFigures } from "@zoonk/learn/rich-text/rich-text-parser";
import { useSpokenText } from "@zoonk/learn/rich-text/use-spoken-text";
import { LessonVisual } from "@zoonk/learn/visuals/lesson-visual";
import { cn } from "@zoonk/ui/lib/utils";
import { Suspense, use, useId } from "react";
import { ActivityCanvasSkeleton } from "../../activities/_components/activity-canvas";
import { ActivityExplore } from "../../activities/activity-explore";
import { PlayerReadScene } from "../../components/player-read-scene";
import { LessonStepPicture, useHasStepPicture } from "../_components/lesson-pictures";
import { LessonStepHeading, useTermHighlighter } from "../_components/lesson-step-text";
import { CornerIcon, MarkedText, hasExampleFrame } from "../_components/marked-text";
import { WaysCompared } from "../_components/ways-compared";
import { ProductAction } from "../controls/product-action";
import { DrawnExplanationView } from "../drawn/drawn-explanation";
import { useLessonPlayerConfig } from "../lesson-player-context";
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

function ExplanationWords({
  step: { content, marks },
  words,
}: {
  step: StepOf<"explanation">;
  /** Its text without the code and tables it ends in, where those stand beside it. */
  words: string | undefined;
}) {
  const { isPageLesson } = useLessonPlayerConfig();
  const highlighter = useTermHighlighter();
  const { compare, text, tip, title, visual } = content;

  if (tip) {
    return (
      <>
        {title && <LessonStepHeading>{title}</LessonStepHeading>}
        <GrammarTipSteps tip={tip} />
      </>
    );
  }

  // Over bars or ways compared, a company's one line is what they say.
  if (isPageLesson && !title && (visual ?? compare)) {
    return <QuestionTitle text={text} />;
  }

  return (
    <>
      {title && <LessonStepHeading>{title}</LessonStepHeading>}
      <MarkedText
        className={cn(
          LESSON_BODY_CLASS,
          // A phone's screenshot is narrower than a computer's column, so its line stands under it.
          isPageLesson && !words && "sm:text-center",
          !isPageLesson && highlighter,
        )}
        marks={marks}
        text={words ?? text}
      />
    </>
  );
}

/** At a desk someone reads what to do on one side and copies it from the other. */
const WORDS_BESIDE_CODE =
  "lg:pointer-fine:grid lg:pointer-fine:max-w-[calc(--spacing(90)+--spacing(12)+56rem)] lg:pointer-fine:grid-cols-[minmax(0,2fr)_minmax(0,5fr)] lg:pointer-fine:gap-12";

function WrittenExplanation({ step }: { step: StepOf<"explanation"> }) {
  const { content, marks } = step;
  const cornerIcon = hasExampleFrame({ marks, text: content.text }) ? null : marks?.icon;
  const hasPicture = useHasStepPicture(step);
  const { isPageLesson } = useLessonPlayerConfig();
  const ideaId = useId();
  const spoken = useSpokenText();
  const idea = content.title ? `${content.title}\n\n${content.text}` : content.text;
  const applied = use(AppliedFigures).find((item) => item.stepId === step.id);
  const explored = !applied && content.explore ? content.explore : null;
  const split = isPageLesson ? splitAtFigures(content.text) : null;

  return (
    <PlayerReadScene className={cn("gap-5 sm:gap-6", split && WORDS_BESIDE_CODE)}>
      <QuestionPages
        fillsPage={hasPicture || [applied, content.visual, explored, split].some(Boolean)}
        support={
          <div className="flow-root w-full" data-slot="lesson-text">
            {cornerIcon && <CornerIcon className="-me-2 -mt-1 mb-2" icon={cornerIcon} />}
            <ExplanationWords step={step} words={split?.words} />
          </div>
        }
      >
        {split && (
          <RichTextBlocks
            canCopy
            className={cn(LESSON_BODY_CLASS, "w-full")}
            text={split.figures}
          />
        )}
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
            <LessonVisual isPlain={isPageLesson} visual={content.visual} />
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
        {content.compare && <WaysCompared compare={content.compare} />}
        <ProductAction step={step} />
        {content.exampleLineSlot && (
          <ExampleLine key={step.id} everyday={content.exampleLineSlot.line} stepId={step.id} />
        )}
      </QuestionPages>
    </PlayerReadScene>
  );
}
