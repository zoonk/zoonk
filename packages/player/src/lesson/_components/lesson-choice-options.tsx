"use client";

import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import {
  PlayerChoiceSceneOptionText,
  PlayerChoiceSceneOptions,
} from "../../components/player-choice-scene";

type ChoiceOption = { id: string; isCorrect: boolean; text: string };

export function LessonChoiceOptions({
  result,
  isGuess = false,
  isLocked,
  onSelect,
  options,
  selectedId,
}: {
  result: { checked: boolean; isCorrect: boolean } | undefined;
  isGuess?: boolean;
  isLocked: boolean;
  onSelect: (optionId: string | null) => void;
  options: readonly ChoiceOption[];
  selectedId: string | null;
}) {
  return (
    <PlayerChoiceSceneOptions
      isChecked={result?.checked === true}
      pickedCorrect={result?.isCorrect}
      isGuess={isGuess}
      isLocked={isLocked}
      onSelect={(id) => onSelect(id === selectedId ? null : id)}
      options={options.map((option) => ({
        content: (
          <PlayerChoiceSceneOptionText>
            <LessonRichText text={option.text} />
          </PlayerChoiceSceneOptionText>
        ),
        isCorrect: option.isCorrect,
        key: option.id,
      }))}
      selectedKey={selectedId}
    />
  );
}
