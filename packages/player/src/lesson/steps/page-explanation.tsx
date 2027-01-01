"use client";

import { QuestionPages } from "@zoonk/learn/_components/question-pages";
import { QuestionTitle } from "@zoonk/learn/_components/question-title";
import { LESSON_BODY_CLASS, RichTextBlocks } from "@zoonk/learn/rich-text/rich-text-blocks";
import { type WordsAndFigures, splitAtFigures } from "@zoonk/learn/rich-text/rich-text-parser";
import { LessonVisual } from "@zoonk/learn/visuals/lesson-visual";
import { cn } from "@zoonk/ui/lib/utils";
import { PlayerReadScene } from "../../components/player-read-scene";
import { LessonOpening } from "../_components/lesson-opening";
import { LessonStepPicture } from "../_components/lesson-pictures";
import { MarkedText } from "../_components/marked-text";
import { getShownSize } from "../_components/product-picture";
import { ProductPlace } from "../_components/product-place";
import { WaysCompared } from "../_components/ways-compared";
import { ProductAction } from "../controls/product-action";
import { type StepOf } from "./lesson-step-view-props";

type Explanation = StepOf<"explanation">;

/**
 * At a desk someone reads what to do on one side and copies it, or finds it on the product's own
 * screen, on the other. Why it's so and a link stay under the words, which stand at the top of the
 * code they're about and at the middle of a picture.
 */
const BESIDE_CLASS =
  "lg:pointer-fine:grid lg:pointer-fine:max-w-[84rem] lg:pointer-fine:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] lg:pointer-fine:gap-x-14";

const BESIDE_CODE_CLASS = "lg:pointer-fine:grid-rows-[auto_auto_1fr]";
const BESIDE_PICTURE_CLASS = "lg:pointer-fine:grid-rows-[1fr_auto_auto_1fr]";

/** A phone's screen leaves a computer's column room to spare; a computer's own needs all of it. */
function isWidePicture({ content: { frame }, image }: Explanation): boolean {
  if (!image) {
    return false;
  }

  const { height, width } = getShownSize({ frame, image });
  return width > height;
}

/** What to do or notice. With nothing to show but a small drawing or a little code, it's said in large type. */
function Words({
  isBeside,
  isByPicture,
  isSaid,
  step,
  text,
}: {
  isBeside: boolean;
  isByPicture: boolean;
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
        // A picture is often narrower than the column, and centered in it.
        step.image && "sm:question-spread:text-start sm:text-center",
        isByPicture && "lg:pointer-fine:row-start-2 lg:pointer-fine:text-start",
      )}
      data-slot="lesson-text"
    >
      <LessonOpening stepId={step.id} />
      {(visual ?? compare) ? (
        <QuestionTitle text={text} />
      ) : (
        <MarkedText
          className={cn(
            "text-foreground text-xl leading-snug",
            isSaid &&
              "text-[1.625rem] leading-tight tracking-tight text-balance sm:text-4xl sm:leading-tight",
            isBeside && "lg:pointer-fine:text-2xl lg:pointer-fine:leading-snug",
          )}
          marks={step.marks}
          text={text}
        />
      )}
    </div>
  );
}

function CodeAndWhy({ after, figures }: WordsAndFigures) {
  return (
    <>
      <RichTextBlocks
        canCopy
        className={cn(
          LESSON_BODY_CLASS,
          "w-full lg:pointer-fine:row-span-3 lg:pointer-fine:text-[1.1875rem]",
        )}
        text={figures}
      />
      {after && (
        <RichTextBlocks
          className="text-muted-foreground text-base leading-relaxed lg:pointer-fine:text-lg lg:pointer-fine:leading-relaxed [&_code]:text-inherit"
          text={after}
        />
      )}
    </>
  );
}

/**
 * A screen of a company's lesson: one line, and the one thing it's about. Nothing on it grows once
 * it's there, so at a desk it stands in the middle of the room.
 */
export function PageExplanation({ step }: { step: Explanation }) {
  const { compare, place, text, visual } = step.content;
  const code = splitAtFigures(text);
  const isByPicture = !code && isWidePicture(step);
  const isBeside = isByPicture || code?.isBrief === false;
  const isSaid = ![compare, step.image, visual].some(Boolean) && !isBeside;

  return (
    <PlayerReadScene
      className={cn(
        "gap-5 sm:gap-6 lg:pointer-fine:my-auto",
        isBeside && BESIDE_CLASS,
        isBeside && (isByPicture ? BESIDE_PICTURE_CLASS : BESIDE_CODE_CLASS),
        isSaid && "my-auto gap-7 sm:gap-9",
      )}
      data-beside={isBeside || undefined}
      data-centers
      data-said={isSaid || undefined}
    >
      <QuestionPages
        fillsPage={!isSaid && !compare}
        support={
          <Words
            isBeside={isBeside}
            isByPicture={isByPicture}
            isSaid={isSaid}
            step={step}
            text={code?.words ?? text}
          />
        }
      >
        {code && <CodeAndWhy {...code} />}
        <LessonStepPicture
          className={cn(
            "order-first",
            isByPicture &&
              "lg:pointer-fine:order-0 lg:pointer-fine:col-start-2 lg:pointer-fine:row-span-full",
          )}
          hero
          priority
          step={step}
        />
        <LessonVisual isPlain visual={visual} />
        {place && <ProductPlace canCopy place={place} />}
        {compare && <WaysCompared compare={compare} />}
        <ProductAction className={cn(isByPicture && "lg:pointer-fine:row-start-3")} step={step} />
      </QuestionPages>
    </PlayerReadScene>
  );
}
