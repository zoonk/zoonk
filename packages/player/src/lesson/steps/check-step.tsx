"use client";

import { QuestionPages } from "@zoonk/learn/_components/question-pages";
import { isLongReading } from "@zoonk/learn/_utils/fills-page";
import { PlayerChoiceScene } from "../../components/player-choice-scene";
import { LessonChoiceOptions } from "../_components/lesson-choice-options";
import { LessonPictureOptions } from "../_components/lesson-picture-options";
import {
  LessonStepPicture,
  useHasStepPicture,
  useIsRequiredPictureDrawing,
  useShowsAskedPicture,
} from "../_components/lesson-pictures";
import { LessonQuestionSupport } from "../_components/lesson-question-support";
import { LessonQuestion } from "../_components/lesson-step-text";
import { splitQuestionData } from "../_utils/lesson-aside";
import { ExplainFirstButton } from "../controls/explain-first-button";
import { type LessonStepViewProps, type StepOf } from "./lesson-step-view-props";

export function CheckStepView({
  answer,
  isLocked,
  onAnswer,
  result,
  recap,
  step,
}: LessonStepViewProps<StepOf<"check">>) {
  const selectedId = answer?.kind === "check" ? answer.optionId : null;
  const isRequiredPictureDrawing = useIsRequiredPictureDrawing(step);
  const hasPicture = useHasStepPicture(step);
  const showsPicture = useShowsAskedPicture(step);
  const hasPictureOptions = step.content.options.some((option) => option.picture);
  const { data, question } = splitQuestionData(step.content.question);

  function select(optionId: string | null) {
    onAnswer(optionId ? { kind: "check", optionId } : null);
  }

  const hasSupport = [showsPicture, step.content.context, step.content.visual, data].some(Boolean);

  return (
    <PlayerChoiceScene>
      <QuestionPages
        fillsPage={
          hasPicture ||
          Boolean(step.content.visual) ||
          isLongReading(step.content.context, step.content.question)
        }
        question={question && <LessonQuestion>{question}</LessonQuestion>}
        recap={recap}
        support={
          hasSupport && (
            <LessonQuestionSupport
              context={step.content.context}
              data={data}
              visual={step.content.visual}
            >
              <LessonStepPicture asks step={step} />
            </LessonQuestionSupport>
          )
        }
      >
        {hasPictureOptions ? (
          <LessonPictureOptions
            result={result}
            isLocked={isLocked || isRequiredPictureDrawing}
            onSelect={select}
            options={step.content.options}
            selectedId={selectedId}
            step={step}
          />
        ) : (
          <LessonChoiceOptions
            result={result}
            isLocked={isLocked || isRequiredPictureDrawing}
            onSelect={select}
            options={step.content.options}
            selectedId={selectedId}
          />
        )}

        <ExplainFirstButton />
      </QuestionPages>
    </PlayerChoiceScene>
  );
}
