"use client";

import { parseRichBlocks } from "@zoonk/learn/rich-text/rich-text-parser";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { Suspense, useLayoutEffect } from "react";
import { ActivityCanvasSkeleton } from "../../activities/_components/activity-canvas";
import { ActivityStep } from "../../activities/activity-step";
import {
  LessonStepPicture,
  useHasStepPicture,
  useIsRequiredPictureDrawing,
} from "../_components/lesson-pictures";
import { LessonContext } from "../_components/lesson-step-text";
import { LESSON_CONTENT_ID } from "../_utils/lesson-focus";
import { useLessonPlayer } from "../lesson-player-context";
import { type LessonStepViewProps, type StepOf } from "./lesson-step-view-props";
import { type PracticeView } from "./practice-view";

export const practiceView = createOnDemand(() => import("./practice-view"));

type Props = React.ComponentProps<typeof PracticeView>;

function Practice(props: Props) {
  const { screen } = useLessonPlayer();
  const view = screen.step?.id === props.stepId ? screen.practice?.view : null;

  useLayoutEffect(() => {
    if (view) {
      document.querySelector(`#${LESSON_CONTENT_ID}`)?.scrollTo({ top: 0 });
    }
  }, [view]);

  return <PracticeBody {...props} key={screen.practicingAgain ? props.phase : "original"} />;
}

function PracticeBody(props: Props) {
  const { PracticeView: View } = practiceView.useRequiredModule();
  return <View {...props} />;
}

export function ActivityStepView({
  answer,
  isLocked,
  onAnswer,
  recap,
  result,
  step,
}: LessonStepViewProps<StepOf<"activity">>) {
  const isRequiredPictureDrawing = useIsRequiredPictureDrawing(step);
  const hasPicture = useHasStepPicture(step);

  const View = step.content.practice ? Practice : ActivityStep;
  const excerpt = step.content.template === "categorize" && step.content.fields.excerpt;

  return (
    <Suspense fallback={<ActivityCanvasSkeleton />}>
      <View
        recap={recap}
        key={step.content.template}
        stepId={step.id}
        answer={answer?.kind === "activity" ? answer.answer : null}
        expected={result?.expected}
        content={step.content}
        isCorrect={result?.checked ? result.isCorrect : null}
        isLocked={isRequiredPictureDrawing}
        onAnswerChange={(value) => {
          if (!isLocked) {
            onAnswer(value ? { answer: value, kind: "activity" } : null);
          }
        }}
        phase={result ? "checked" : "answering"}
        score={step.score}
        hasPicture={hasPicture}
        picture={
          <>
            <LessonStepPicture asks step={step} />
            {excerpt && (
              <blockquote
                className={
                  parseRichBlocks(excerpt).some((block) => block.kind === "table")
                    ? undefined
                    : "border-viz-accent border-s-3 ps-3"
                }
                dir="auto"
              >
                <LessonContext>{excerpt}</LessonContext>
              </blockquote>
            )}
          </>
        }
      />
    </Suspense>
  );
}
