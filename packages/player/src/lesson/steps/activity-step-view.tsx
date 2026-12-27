"use client";

import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import { QuestionPages } from "@zoonk/learn/_components/question-pages";
import { parseRichBlocks } from "@zoonk/learn/rich-text/rich-text-parser";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { useExtracted } from "next-intl";
import { Suspense, useId, useLayoutEffect } from "react";
import { ActivityCanvasSkeleton } from "../../activities/_components/activity-canvas";
import { isHandsOn } from "../../activities/_utils/hands-on-tools";
import { ActivityStep } from "../../activities/activity-step";
import { BrowserCanvas, CanvasBoundary } from "../../activities/browser-canvas";
import { InteractiveStepLayout } from "../../components/step-layouts";
import { PlayerInteractionContext, usePlayerInteractionState } from "../../player-context";
import {
  LessonStepPicture,
  useHasStepPicture,
  useIsRequiredPictureDrawing,
} from "../_components/lesson-pictures";
import { LessonBody, LessonContext, LessonQuestion } from "../_components/lesson-step-text";
import { LESSON_CONTENT_ID } from "../_utils/lesson-focus";
import { useLessonPlayer } from "../lesson-player-context";
import { type LessonStepViewProps, type StepOf } from "./lesson-step-view-props";
import { type PracticeView } from "./practice-view";

export const practiceView = createOnDemand(() => import("./practice-view"));

type Props = React.ComponentProps<typeof PracticeView>;

/** A tool that's only watched is part of the page: the panel says hands go there. */
const WATCHED_CLASS =
  "*:data-[slot=activity-canvas]:rounded-none *:data-[slot=activity-canvas]:bg-transparent *:data-[slot=activity-canvas]:p-0";

function PracticeBridge({
  content,
  picture,
  recap,
  score,
}: Pick<Props, "content" | "picture" | "recap" | "score">) {
  const t = useExtracted();
  const labelId = useId();
  const interaction = usePlayerInteractionState();
  const bridge = content.practice?.bridge;

  if (!bridge) {
    return null;
  }

  const isWatched = isHandsOn(content);

  return (
    <InteractiveStepLayout>
      <QuestionPages
        support={
          <>
            <div className="flex flex-col gap-2">
              {!isWatched && <Eyebrow>{t("In practice")}</Eyebrow>}
              <LessonQuestion id={labelId}>{bridge.title}</LessonQuestion>
            </div>
            <LessonBody>{bridge.text}</LessonBody>
            {recap}
          </>
        }
      >
        {picture}
        {content.template !== "labeledDiagram" && (
          <PlayerInteractionContext value={isWatched ? interaction : "paused"}>
            <div className={isWatched ? WATCHED_CLASS : undefined} inert={!isWatched}>
              <CanvasBoundary>
                <BrowserCanvas
                  preview
                  labelId={labelId}
                  answer={null}
                  expected={null}
                  content={content}
                  phase="answering"
                  onAnswerChange={() => null}
                  score={score}
                />
              </CanvasBoundary>
            </div>
          </PlayerInteractionContext>
        )}
      </QuestionPages>
    </InteractiveStepLayout>
  );
}

function Practice(props: Props) {
  const { screen } = useLessonPlayer();
  const view = screen.step?.id === props.stepId ? screen.practice?.view : null;

  useLayoutEffect(() => {
    if (view) {
      document.querySelector(`#${LESSON_CONTENT_ID}`)?.scrollTo({ top: 0 });
    }
  }, [view]);

  if (view === "bridge") {
    return (
      <PracticeBridge
        content={props.content}
        picture={props.picture}
        recap={props.recap}
        score={props.score}
      />
    );
  }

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
