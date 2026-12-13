"use client";

import { type DraggableAttributes, type DraggableSyntheticListeners } from "@dnd-kit/core";
import { normalizeArrangeWord } from "@zoonk/core/player/contracts/arrange-words-answers";
import { type WordBankOption } from "@zoonk/core/player/contracts/prepare-lesson-data";
import { useAnswerFeel } from "@zoonk/learn/_components/answer-feel";
import { ANSWER_TONE } from "@zoonk/learn/_components/answer-tone";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { type StepResult } from "../step-answer";
import { removeKeepingFocus } from "./_utils/word-bank-focus";
import { RomanizationText } from "./romanization-text";
import { WORD_CHIP_CLASS } from "./word-bank-option-content";

export type PlacedWord = WordBankOption & { id: string };

/**
 * The words draw the same without the drag code, so it loads once the page is up instead of with
 * it, and the server's words hydrate as they are.
 */
const answerDrag = createOnDemand(() => import("./arrange-words-drag"));

export type TileProps = {
  /** The word's place in the drag order. */
  id: string;
  isLocked: boolean;
  onClick: () => void;
  option: WordBankOption;
  position: number;
  resultState?: "correct" | "incorrect";
};

export type TileDrag = {
  attributes: DraggableAttributes;
  isDragging: boolean;
  listeners: DraggableSyntheticListeners;
  setNodeRef: (node: HTMLElement | null) => void;
  style: React.CSSProperties;
};

function getWordResultState({
  correctWords,
  isCorrect,
  position,
  word,
}: {
  correctWords: string[];
  isCorrect: boolean;
  position: number;
  word: string;
}): "correct" | "incorrect" {
  const expected = correctWords[position];

  const isInPlace =
    expected !== undefined && normalizeArrangeWord(expected) === normalizeArrangeWord(word);

  return isCorrect || isInPlace ? "correct" : "incorrect";
}

export function PlacedWordTile({
  drag,
  isLocked,
  onClick,
  option,
  position,
  resultState,
}: TileProps & { drag?: TileDrag }) {
  const t = useExtracted();
  const hasResult = Boolean(resultState);

  const ariaLabel = (() => {
    if (hasResult) {
      const result =
        resultState === "correct"
          ? t({
              description: "[word-status] Indicates that a word was entered or placed correctly.",
              id: "wordPlacementCorrect",
              message: "Correct",
            })
          : t("Incorrect");

      return t("{item}. {result}.", { item: option.word, result });
    }

    return t("Position {position}: {item}. Tap to remove.", {
      item: option.word,
      position: String(position + 1),
    });
  })();

  return (
    <button
      {...drag?.attributes}
      {...drag?.listeners}
      aria-label={ariaLabel}
      className={cn(
        WORD_CHIP_CLASS,
        isLocked ? "pointer-events-none" : "hover:bg-muted/60 touch-none",
        drag?.isDragging && "opacity-30",
        resultState === "correct" && ANSWER_TONE.right,
        resultState === "incorrect" && ANSWER_TONE.wrong,
      )}
      disabled={isLocked}
      onClick={(event) => removeKeepingFocus(event, onClick)}
      ref={drag?.setNodeRef}
      style={drag?.style}
      type="button"
    >
      <span>{option.word}</span>

      <RomanizationText>{option.romanization}</RomanizationText>
    </button>
  );
}

export type AnswerAreaProps = {
  correctWords: string[];
  isLocked: boolean;
  onDragStart: () => void;
  onMove: (move: { from: number; to: number }) => void;
  onRemove: (index: number) => void;
  placedWords: PlacedWord[];
  result?: StepResult;
};

export function AnswerWords({
  correctWords,
  isLocked,
  onRemove,
  placedWords,
  result,
  tile: Tile = PlacedWordTile,
}: AnswerAreaProps & { tile?: (props: TileProps) => React.ReactNode }) {
  const t = useExtracted();
  const { arrives } = useAnswerFeel();

  return (
    <div
      aria-label={t("Your answer")}
      className="border-border flex min-h-16 flex-wrap items-start gap-2 border-b pb-3"
      data-arrives={arrives ? "" : undefined}
      data-slot="word-answer"
      role="group"
    >
      {placedWords.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t("Pick words to build your answer")}</p>
      ) : (
        placedWords.map((option, index) => (
          <Tile
            id={option.id}
            isLocked={isLocked}
            key={option.id}
            onClick={() => onRemove(index)}
            option={option}
            position={index}
            resultState={
              result
                ? getWordResultState({
                    correctWords,
                    isCorrect: result.result.isCorrect,
                    position: index,
                    word: option.word,
                  })
                : undefined
            }
          />
        ))
      )}
    </div>
  );
}

export function ArrangeWordsAnswerArea(props: AnswerAreaProps) {
  const drag = answerDrag.useModule({ enabled: useIsMounted() });
  return drag ? <drag.DraggableAnswerArea {...props} /> : <AnswerWords {...props} />;
}
