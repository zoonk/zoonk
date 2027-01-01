"use client";

import { QuestionPages } from "@zoonk/learn/_components/question-pages";
import { QuestionTitle } from "@zoonk/learn/_components/question-title";
import { LESSON_BODY_CLASS, RichTextBlocks } from "@zoonk/learn/rich-text/rich-text-blocks";
import { type WordsAndFigures, splitAtFigures } from "@zoonk/learn/rich-text/rich-text-parser";
import { LessonVisual } from "@zoonk/learn/visuals/lesson-visual";
import { cn } from "@zoonk/ui/lib/utils";
import { PlayerReadScene } from "../../components/player-read-scene";
import { LessonOpening, LessonOpeningEnd } from "../_components/lesson-opening";
import { LessonStepPicture } from "../_components/lesson-pictures";
import { MarkedText } from "../_components/marked-text";
import { WaysCompared } from "../_components/ways-compared";
import { ProductAction } from "../controls/product-action";
import { type StepOf } from "./lesson-step-view-props";
import "../company-lesson.css";

type Explanation = StepOf<"explanation">;

/** What to do or notice. With nothing to show, or only a little code, a phone says it in large type. */
function Words({
  isSaid,
  step,
  text,
}: {
  isSaid: boolean;
  step: Explanation;
  /** What the screen says before its code, or all of it. */
  text: string;
}) {
  const { compare, visual } = step.content;

  return (
    <div
      className={cn(
        "flex w-full flex-col",
        isSaid ? "gap-3 sm:gap-4" : "gap-1.5",
        step.image && "page-caption",
      )}
      data-slot="lesson-text"
    >
      <LessonOpening stepId={step.id} />
      {(visual ?? compare) ? (
        <QuestionTitle text={text} />
      ) : (
        <MarkedText className="page-line text-foreground" marks={step.marks} text={text} />
      )}
    </div>
  );
}

function CodeAndWhy({ after, figures }: WordsAndFigures) {
  return (
    <>
      <RichTextBlocks canCopy className={cn(LESSON_BODY_CLASS, "w-full")} text={figures} />
      {after && <RichTextBlocks className="page-why text-muted-foreground" text={after} />}
    </>
  );
}

/** A screen of a company's lesson: one line, and the one thing it's about. */
export function PageExplanation({ step }: { step: Explanation }) {
  const { compare, text, visual } = step.content;
  const code = splitAtFigures(text);
  const isSaid = ![compare, step.image, visual].some(Boolean) && code?.isBrief !== false;

  return (
    <PlayerReadScene
      className="page-screen"
      data-centers
      data-page-screen
      data-said={isSaid || undefined}
    >
      <QuestionPages
        fillsPage={!isSaid && !compare}
        support={<Words isSaid={isSaid} step={step} text={code?.words ?? text} />}
      >
        {code && <CodeAndWhy {...code} />}
        <LessonStepPicture className="page-picture" hero priority step={step} />
        <LessonVisual isPlain visual={visual} />
        {compare && <WaysCompared compare={compare} />}
        <ProductAction step={step} />
        <LessonOpeningEnd stepId={step.id} />
      </QuestionPages>
    </PlayerReadScene>
  );
}
