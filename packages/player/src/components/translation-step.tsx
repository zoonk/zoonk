"use client";

import {
  type SerializedStep,
  type TranslationOption,
} from "@zoonk/core/player/contracts/prepare-lesson-data";
import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import { QuestionPages } from "@zoonk/learn/_components/question-pages";
import { useExtracted } from "next-intl";
import { type SelectedAnswer, type StepResult } from "../step-answer";
import { useOptionAudio } from "../use-word-audio";
import {
  PlayerChoiceScene,
  PlayerChoiceSceneOptionText,
  PlayerChoiceSceneOptions,
  PlayerChoiceScenePrompt,
  PlayerChoiceSceneQuestion,
} from "./player-choice-scene";
import { RomanizationText } from "./romanization-text";

function getSelectedOptionId(selectedAnswer?: SelectedAnswer): string | null {
  if (selectedAnswer?.kind !== "translation") {
    return null;
  }

  return selectedAnswer.selectedOptionId;
}

function TranslationOptionContent({ word }: { word: TranslationOption }) {
  return (
    <>
      <PlayerChoiceSceneOptionText>{word.word}</PlayerChoiceSceneOptionText>
      {word.romanization && <br />}
      <RomanizationText>{word.romanization}</RomanizationText>
    </>
  );
}

export function TranslationStep({
  definesWords = false,
  onSelectAnswer,
  result,
  selectedAnswer,
  step,
}: {
  definesWords?: boolean;
  onSelectAnswer: (answer: SelectedAnswer) => void;
  result?: StepResult;
  selectedAnswer?: SelectedAnswer;
  step: SerializedStep;
}) {
  const t = useExtracted();
  const correctWord = step.word;
  const selectedOptionId = getSelectedOptionId(selectedAnswer);
  const options = step.translationOptions;
  const isChecked = result !== undefined && result.checked !== false;

  const play = useOptionAudio(options);

  const handleSelect = (id: string) => {
    play?.(options.find((word) => word.id === id)?.audioUrl ?? null);
    onSelectAnswer({ kind: "translation", selectedOptionId: id });
  };

  if (!correctWord) {
    return null;
  }

  return (
    <PlayerChoiceScene>
      <QuestionPages
        support={
          <PlayerChoiceScenePrompt>
            <Eyebrow>{definesWords ? t("Which one means this?") : t("Translate")}</Eyebrow>
            <PlayerChoiceSceneQuestion>{correctWord.translation}</PlayerChoiceSceneQuestion>
          </PlayerChoiceScenePrompt>
        }
      >
        <PlayerChoiceSceneOptions
          isChecked={isChecked}
          isLocked={result !== undefined}
          pickedCorrect={result?.result.isCorrect}
          onSelect={handleSelect}
          options={options.map((word) => ({
            content: <TranslationOptionContent word={word} />,
            isCorrect: word.id === correctWord.id,
            key: word.id,
          }))}
          selectedKey={selectedOptionId}
        />
      </QuestionPages>
    </PlayerChoiceScene>
  );
}
