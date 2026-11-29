"use client";

import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import {
  PlayerChoiceSceneOptionText,
  PlayerChoiceSceneOptions,
} from "../../components/player-choice-scene";

type ChoiceOption = { id: string; isCorrect: boolean; text: string };

export function LessonChoiceOptions({
  isChecked,
  isGuess = false,
  isLocked,
  onSelect,
  options,
  selectedId,
}: {
  isChecked: boolean;
  isGuess?: boolean;
  isLocked: boolean;
  onSelect: (optionId: string | null) => void;
  options: readonly ChoiceOption[];
  selectedId: string | null;
}) {
  return (
    <PlayerChoiceSceneOptions
      isChecked={isChecked}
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
