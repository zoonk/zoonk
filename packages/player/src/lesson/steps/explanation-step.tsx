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
import { getShownSize } from "../_components/product-picture";
import { ProductPlace } from "../_components/product-place";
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

/** A company's line says what to do, so it's read first and largest. */
const LINE_CLASS = "text-foreground text-xl leading-snug";

const SAID_CLASS =
  "text-foreground text-[1.625rem] leading-tight tracking-tight text-balance sm:text-4xl sm:leading-tight";

function ExplanationWords({
  isBeside,
  isSaid,
  step: { content, marks },
  words,
}: {
  isBeside: boolean;
  /** Nothing stands beside the line but a small drawing. */
  isSaid: boolean;
  step: StepOf<"explanation">;
  /** Its text up to its code and tables, where those stand beside it. */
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
          isPageLesson ? LINE_CLASS : [LESSON_BODY_CLASS, highlighter],
          isSaid && SAID_CLASS,
          // A phone's screenshot is narrower than a computer's column, so its line stands under it.
          isPageLesson && !words && !isSaid && "sm:text-center",
          isBeside && "lg:pointer-fine:text-start",
        )}
        marks={marks}
        text={words ?? text}
      />
    </>
  );
}

/**
 * At a desk someone reads what to do on one side and copies it, or finds it on the product's own
 * screen, on the other. Why it's so and a link stay
 * under the words.
 */
const WORDS_BESIDE =
  "lg:pointer-fine:grid lg:pointer-fine:max-w-[calc(--spacing(90)+--spacing(12)+56rem)] lg:pointer-fine:grid-cols-[minmax(0,2fr)_minmax(0,5fr)] lg:pointer-fine:grid-rows-[auto_auto_1fr] lg:pointer-fine:gap-x-12";

const BESIDE_WORDS = "lg:pointer-fine:order-none lg:pointer-fine:row-span-3";

/** A phone's screen leaves a computer's column room to spare; a computer's own needs all of it. */
function isWidePicture({
  content,
  image,
}: Pick<StepOf<"explanation">, "content" | "image">): boolean {
  if (!image) {
    return false;
  }

  const { height, width } = getShownSize({ frame: content.frame, image });
  return width > height;
}

/**
 * How a company's screen is laid out: its words beside its code, its tables or a wide picture, or by
 * themselves in the middle, with at most the drawing of what to press under them.
 */
function usePageLayout({ content, image }: Pick<StepOf<"explanation">, "content" | "image">) {
  const { isPageLesson } = useLessonPlayerConfig();
  const { compare, explore, text, visual } = content;
  const split = isPageLesson ? splitAtFigures(text) : null;
  const isBeside = split !== null || (isPageLesson && isWidePicture({ content, image }));
  const isSaid = isPageLesson && ![compare, explore, image, split, visual].some(Boolean);

  return {
    className: cn(
      "gap-5 sm:gap-6",
      isBeside && WORDS_BESIDE,
      isSaid && "flex-1 justify-center gap-7 sm:gap-9",
    ),
    isBeside,
    isSaid,
    split,
  };
}

function DrawnPlace({ place }: Pick<StepOf<"explanation">["content"], "place">) {
  return place && <ProductPlace canCopy place={place} />;
}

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
  const { className, isBeside, isSaid, split } = usePageLayout(step);

  return (
    <PlayerReadScene className={className} data-beside={isBeside || undefined}>
      <QuestionPages
        fillsPage={hasPicture || [applied, content.visual, explored, split].some(Boolean)}
        support={
          <div className="flow-root w-full" data-slot="lesson-text">
            {cornerIcon && <CornerIcon className="-me-2 -mt-1 mb-2" icon={cornerIcon} />}
            <ExplanationWords
              isBeside={isBeside}
              isSaid={isSaid}
              step={step}
              words={split?.words}
            />
          </div>
        }
      >
        {split && (
          <RichTextBlocks
            canCopy
            className={cn(LESSON_BODY_CLASS, "w-full", BESIDE_WORDS)}
            text={split.figures}
          />
        )}
        {split?.after && (
          <RichTextBlocks
            className="text-muted-foreground text-base leading-relaxed"
            text={split.after}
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
              className={cn(!explored && "order-first", isBeside && BESIDE_WORDS)}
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
        <DrawnPlace place={content.place} />
        {content.compare && <WaysCompared compare={content.compare} />}
        <ProductAction step={step} />
        {content.exampleLineSlot && (
          <ExampleLine key={step.id} everyday={content.exampleLineSlot.line} stepId={step.id} />
        )}
      </QuestionPages>
    </PlayerReadScene>
  );
}
