"use client";

import { type DraggableAttributes, type DraggableSyntheticListeners } from "@dnd-kit/core";
import { arrangedWordMarks } from "@zoonk/core/player/contracts/arrange-words-answers";
import { type WordBankOption } from "@zoonk/core/player/contracts/prepare-lesson-data";
import { useAnswerFeel } from "@zoonk/learn/_components/answer-feel";
import { ANSWER_MARK_CLASS, ANSWER_TONE } from "@zoonk/learn/_components/answer-tone";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { cn } from "@zoonk/ui/lib/utils";
import { CheckIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type StepResult } from "../step-answer";
import { getTextDirection } from "./_utils/text-direction";
import { removeKeepingFocus } from "./_utils/word-bank-focus";
import { RomanizationText } from "./romanization-text";
import { type PlacedWord } from "./word-bank";
import { WORD_CHIP_CLASS } from "./word-bank-option-content";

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
  const label = option.tileWord ?? option.word;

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

      return t("{item}. {result}.", { item: label, result });
    }

    return t("Position {position}: {item}. Remove.", {
      item: label,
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
      <span>{label}</span>

      <RomanizationText>{option.romanization}</RomanizationText>
    </button>
  );
}

/**
 * A reply in a conversation is built inside the learner's own bubble, which its cue labels. It holds
 * two rows of words from the start (`tall` for words with a reading under them), so it never grows
 * while the learner builds.
 */
export type AnswerBubble = { labelledBy: string; tall: boolean };

/** `language` is the tiles' own, so they flow the way it's read. */
export type AnswerAreaProps = {
  bubble?: AnswerBubble;
  correctWords: string[];
  isLocked: boolean;
  language?: string;
  onDragStart: () => void;
  onMove: (move: { from: number; to: number }) => void;
  onRemove: (index: number) => void;
  placedWords: PlacedWord[];
  result?: StepResult;
};

const BUBBLE_CLASS =
  "flex flex-wrap content-start items-start gap-2 rounded-[0.75rem_0.75rem_0.25rem_0.75rem] border p-2 transition-colors";

function bubbleClass({
  bubble,
  empty,
  right,
}: {
  bubble: AnswerBubble;
  empty: boolean;
  right: boolean;
}) {
  return cn(
    BUBBLE_CLASS,
    bubble.tall ? "min-h-35" : "min-h-28",
    empty && "border-dashed",
    right ? "bg-success/9 border-success" : "border-border",
  );
}

export function AnswerWords({
  bubble,
  correctWords,
  isLocked,
  language,
  onRemove,
  placedWords,
  result,
  tile: Tile = PlacedWordTile,
}: AnswerAreaProps & { tile?: (props: TileProps) => React.ReactNode }) {
  const t = useExtracted();
  const { arrives } = useAnswerFeel();

  const marks =
    result && !result.result.isCorrect
      ? arrangedWordMarks({ expected: correctWords, placed: placedWords.map(({ word }) => word) })
      : null;

  function mark(index: number) {
    if (!result) {
      return;
    }

    return marks && !marks[index] ? "incorrect" : "correct";
  }

  const empty = placedWords.length === 0;
  const right = Boolean(result?.result.isCorrect);

  const words = (
    <div
      aria-label={bubble ? undefined : t("Your answer")}
      aria-labelledby={bubble?.labelledBy}
      className={
        bubble
          ? bubbleClass({ bubble, empty, right })
          : "border-border flex min-h-16 flex-wrap items-start gap-2 border-b pb-3"
      }
      data-arrives={arrives ? "" : undefined}
      data-bar-anchor=""
      data-slot="word-answer"
      dir={language && getTextDirection(language)}
      lang={language}
      role="group"
    >
      {empty && !bubble && (
        <p className={cn("text-muted-foreground text-sm", isLocked && "invisible")}>
          {t("Pick words to build your answer")}
        </p>
      )}

      {!empty &&
        placedWords.map((option, index) => (
          <Tile
            id={option.id}
            isLocked={isLocked}
            key={option.id}
            onClick={() => onRemove(index)}
            option={option}
            position={index}
            resultState={mark(index)}
          />
        ))}
    </div>
  );

  if (!bubble) {
    return words;
  }

  // The check sits beside the bubble, in the room its tail leaves, so it never covers a word.
  return (
    <div
      className="relative w-4/5 self-end"
      data-arrives={arrives ? "" : undefined}
      data-result={right ? "right" : undefined}
    >
      {right && (
        <span
          aria-hidden="true"
          className={cn(ANSWER_MARK_CLASS, "text-success absolute -inset-s-7 bottom-2")}
        >
          <CheckIcon />
        </span>
      )}

      {words}
    </div>
  );
}

export function ArrangeWordsAnswerArea(props: AnswerAreaProps) {
  const drag = answerDrag.useModule({ enabled: useIsMounted() });
  return drag ? <drag.DraggableAnswerArea {...props} /> : <AnswerWords {...props} />;
}
