"use client";

import { type ExerciseImage } from "@zoonk/core/library/steps/contract/language-exercises";
import { QuestionPages } from "@zoonk/learn/_components/question-pages";
import { isLongReading } from "@zoonk/learn/_utils/fills-page";
import { type StepResult } from "../step-answer";
import {
  PlayerChoiceScene,
  PlayerChoiceSceneContext,
  PlayerChoiceSceneOptionText,
  PlayerChoiceSceneOptions,
  PlayerChoiceScenePrompt,
  PlayerChoiceSceneQuestion,
} from "./player-choice-scene";
import { StepImageView } from "./step-image";

function ChoiceStepImage({ image }: { image: ExerciseImage }) {
  return (
    <div
      className="relative h-[40dvh] w-full overflow-hidden rounded-xl"
      data-slot="choice-step-image"
    >
      <StepImageView image={image} />
    </div>
  );
}

export function ChoiceStepLayout({
  context,
  image,
  result,
  onSelect,
  options,
  question,
  selectedKey,
}: {
  context?: string | null;
  image?: ExerciseImage | null;
  result?: StepResult;
  onSelect: (key: string) => void;
  options: readonly { isCorrect: boolean; key: string; text: string }[];
  question?: string | null;
  selectedKey: string | null;
}) {
  const support = (image || context) && (
    <div className="flex flex-col gap-3 lg:gap-4">
      {image && <ChoiceStepImage image={image} />}
      <PlayerChoiceSceneContext>{context}</PlayerChoiceSceneContext>
    </div>
  );

  return (
    <PlayerChoiceScene>
      <QuestionPages
        fillsPage={Boolean(image) || isLongReading(context, question)}
        support={
          (support || question) && (
            <>
              {support}
              {question && (
                <PlayerChoiceScenePrompt>
                  <PlayerChoiceSceneQuestion>{question}</PlayerChoiceSceneQuestion>
                </PlayerChoiceScenePrompt>
              )}
            </>
          )
        }
      >
        <PlayerChoiceSceneOptions
          isChecked={result !== undefined && result.checked !== false}
          isLocked={result !== undefined}
          pickedCorrect={result?.result.isCorrect}
          onSelect={onSelect}
          options={options.map((option) => ({
            content: <PlayerChoiceSceneOptionText>{option.text}</PlayerChoiceSceneOptionText>,
            isCorrect: option.isCorrect,
            key: option.key,
          }))}
          selectedKey={selectedKey}
        />
      </QuestionPages>
    </PlayerChoiceScene>
  );
}
