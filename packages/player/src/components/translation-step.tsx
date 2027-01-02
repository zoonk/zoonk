"use client";

import {
  type SerializedStep,
  type TranslationOption,
} from "@zoonk/core/player/contracts/prepare-lesson-data";
import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import { QuestionPages } from "@zoonk/learn/_components/question-pages";
import { TaughtText } from "@zoonk/learn/language/taught-text";
import { useExtracted } from "next-intl";
import { type SelectedAnswer, type StepResult } from "../step-answer";
import { useOptionAudio } from "../use-word-audio";
import {
  PlayerChoiceScene,
  PlayerChoiceSceneOptionText,
  PlayerChoiceSceneOptions,
  PlayerChoiceScenePrompt,
} from "./player-choice-scene";
import { QuestionText } from "./question-text";
import { RomanizationText } from "./romanization-text";

function TranslationOptionContent({
  language,
  word,
}: {
  language: string;
  word: TranslationOption;
}) {
  return (
    <>
      <TaughtText language={language}>
        <PlayerChoiceSceneOptionText>{word.word}</PlayerChoiceSceneOptionText>
      </TaughtText>
      {word.romanization && <br />}
      <RomanizationText>{word.romanization}</RomanizationText>
    </>
  );
}

export function TranslationStep({
  definesWords = false,
  language,
  onSelectAnswer,
  result,
  selectedAnswer,
  step,
}: {
  definesWords?: boolean;
  language: string;
  onSelectAnswer: (answer: SelectedAnswer) => void;
  result?: StepResult;
  selectedAnswer?: SelectedAnswer;
  step: SerializedStep;
}) {
  const t = useExtracted();
  const correctWord = step.word;

  const selectedOptionId =
    selectedAnswer?.kind === "translation" ? selectedAnswer.selectedOptionId : null;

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
            <QuestionText>{correctWord.translation}</QuestionText>
          </PlayerChoiceScenePrompt>
        }
      >
        <PlayerChoiceSceneOptions
          isChecked={isChecked}
          isLocked={result !== undefined}
          pickedCorrect={result?.result.isCorrect}
          onSelect={handleSelect}
          options={options.map((word) => ({
            content: <TranslationOptionContent language={language} word={word} />,
            isCorrect: word.id === correctWord.id,
            key: word.id,
          }))}
          selectedKey={selectedOptionId}
        />
      </QuestionPages>
    </PlayerChoiceScene>
  );
}
