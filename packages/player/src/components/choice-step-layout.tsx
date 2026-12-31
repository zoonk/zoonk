"use client";

import { type ExerciseImage } from "@zoonk/core/library/steps/contract/language-exercises";
import { QuestionPages } from "@zoonk/learn/_components/question-pages";
import { isLongReading } from "@zoonk/learn/_utils/fills-page";
import { splitQuestionData } from "../lesson/_utils/lesson-aside";
import { type StepResult } from "../step-answer";
import {
  PlayerChoiceScene,
  PlayerChoiceSceneOptionText,
  PlayerChoiceSceneOptions,
} from "./player-choice-scene";
import { ContextText, QuestionText } from "./question-text";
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
  reading,
  selectedKey,
}: {
  context?: string | null;
  image?: ExerciseImage | null;
  result?: StepResult;
  onSelect: (key: string) => void;
  options: readonly {
    /** Drawn in place of the text alone. */
    content?: React.ReactNode;
    isCorrect: boolean;
    key: string;
    text: string;
  }[];
  question?: string | null;
  /** The context as this screen draws it, when it's what the learner came to read. */
  reading?: React.ReactNode;
  selectedKey: string | null;
}) {
  const { data, question: asked } = splitQuestionData(question ?? "");

  const support = (image || context || data) && (
    <div className="flex flex-col gap-3 lg:gap-4">
      {image && <ChoiceStepImage image={image} />}
      {reading ?? (context && <ContextText>{context}</ContextText>)}
      {data && <ContextText>{data}</ContextText>}
    </div>
  );

  return (
    <PlayerChoiceScene>
      <QuestionPages
        fillsPage={Boolean(image) || isLongReading(context, question)}
        question={asked && <QuestionText>{asked}</QuestionText>}
        support={support}
      >
        <PlayerChoiceSceneOptions
          isChecked={result !== undefined && result.checked !== false}
          isLocked={result !== undefined}
          pickedCorrect={result?.result.isCorrect}
          onSelect={onSelect}
          options={options.map((option) => ({
            content: option.content || (
              <PlayerChoiceSceneOptionText>{option.text}</PlayerChoiceSceneOptionText>
            ),
            isCorrect: option.isCorrect,
            key: option.key,
          }))}
          selectedKey={selectedKey}
        />
      </QuestionPages>
    </PlayerChoiceScene>
  );
}
