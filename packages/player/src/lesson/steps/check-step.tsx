"use client";

import { QuestionPages } from "@zoonk/learn/_components/question-pages";
import { PlayerChoiceScene, PlayerChoiceScenePrompt } from "../../components/player-choice-scene";
import { LessonChoiceOptions } from "../_components/lesson-choice-options";
import { LessonPictureOptions } from "../_components/lesson-picture-options";
import { LessonStepPicture, useIsRequiredPictureDrawing } from "../_components/lesson-pictures";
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
  step,
}: LessonStepViewProps<StepOf<"check">>) {
  const selectedId = answer?.kind === "check" ? answer.optionId : null;
  const isRequiredPictureDrawing = useIsRequiredPictureDrawing(step);
  const hasPictureOptions = step.content.options.some((option) => option.picture);
  const { data, question } = splitQuestionData(step.content.question);

  function select(optionId: string | null) {
    onAnswer(optionId ? { kind: "check", optionId } : null);
  }

  const support = (
    <LessonQuestionSupport context={step.content.context} data={data} visual={step.content.visual}>
      <LessonStepPicture asks step={step} />
    </LessonQuestionSupport>
  );

  const beside = Boolean(step.content.context?.trim());

  return (
    <PlayerChoiceScene>
      <QuestionPages support={beside && support}>
        <PlayerChoiceScenePrompt>
          {!beside && support}
          <LessonQuestion>{question}</LessonQuestion>
        </PlayerChoiceScenePrompt>

        {hasPictureOptions ? (
          <LessonPictureOptions
            isChecked={Boolean(result)}
            isLocked={isLocked || isRequiredPictureDrawing}
            onSelect={select}
            options={step.content.options}
            selectedId={selectedId}
            step={step}
          />
        ) : (
          <LessonChoiceOptions
            isChecked={Boolean(result)}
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
