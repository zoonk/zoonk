"use client";

import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import {
  PlayerChoiceSceneOptionText,
  PlayerChoiceSceneOptions,
} from "../../components/player-choice-scene";

type ChoiceOption = { id: string; isCorrect: boolean; text: string };

/**
 * `unscored` is a situation's move: once made it stays picked with no right or wrong mark. `tags`
 * marks options by id, such as the move the learner made last time.
 */
export function LessonChoiceOptions({
  result,
  isGuess = false,
  isLocked,
  onSelect,
  options,
  selectedId,
  tags,
  unscored = false,
}: {
  result: { checked: boolean; isCorrect: boolean } | undefined;
  isGuess?: boolean;
  isLocked: boolean;
  onSelect: (optionId: string | null) => void;
  options: readonly ChoiceOption[];
  selectedId: string | null;
  tags?: Readonly<Record<string, React.ReactNode>>;
  unscored?: boolean;
}) {
  const isChecked = result?.checked === true;

  return (
    <PlayerChoiceSceneOptions
      isChecked={isChecked && !unscored}
      pickedCorrect={result?.isCorrect}
      isGuess={isGuess}
      isLocked={isLocked || (unscored && isChecked)}
      onSelect={(id) => onSelect(id === selectedId ? null : id)}
      options={options.map((option) => ({
        content: (
          <PlayerChoiceSceneOptionText>
            <LessonRichText text={option.text} />
          </PlayerChoiceSceneOptionText>
        ),
        isCorrect: option.isCorrect,
        key: option.id,
        tag: tags?.[option.id],
      }))}
      selectedKey={selectedId}
    />
  );
}
