"use client";

import { type DraggableAttributes, type DraggableSyntheticListeners } from "@dnd-kit/core";
import { arrangedWordMarks } from "@zoonk/core/player/contracts/arrange-words-answers";
import { type WordBankOption } from "@zoonk/core/player/contracts/prepare-lesson-data";
import { useAnswerFeel } from "@zoonk/learn/_components/answer-feel";
import { ANSWER_TONE } from "@zoonk/learn/_components/answer-tone";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { cn } from "@zoonk/ui/lib/utils";
import { getTextDirection } from "@zoonk/utils/text-direction";
import { useExtracted } from "next-intl";
import { type StepResult } from "../step-answer";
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

    if (isLocked) {
      return label;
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

/** `language` is the tiles' own, so they flow the way it's read. */
export type AnswerAreaProps = {
  correctWords: string[];
  isLocked: boolean;
  language?: string;
  onDragStart: () => void;
  onMove: (move: { from: number; to: number }) => void;
  onRemove: (index: number) => void;
  placedWords: PlacedWord[];
  result?: StepResult;
  /**
   * Whether the bank's tiles have a reading under their word, so the row is as tall before the
   * first.
   */
  romanized: boolean;
};

const BLANK_TEXT = "\u{A0}";

/** A tile nobody sees, so the row is its full height before a word lands in it. */
function EmptyTile({ romanized }: { romanized: boolean }) {
  return (
    <span aria-hidden className={cn(WORD_CHIP_CLASS, "invisible")}>
      <span>{BLANK_TEXT}</span>
      {romanized && <RomanizationText>{BLANK_TEXT}</RomanizationText>}
    </span>
  );
}

export function AnswerWords({
  correctWords,
  isLocked,
  language,
  onRemove,
  placedWords,
  result,
  romanized,
  tile: Tile = PlacedWordTile,
}: AnswerAreaProps & { tile?: (props: TileProps) => React.ReactNode }) {
  const t = useExtracted();
  const { arrives } = useAnswerFeel();

  const marks =
    result && !result.result.isCorrect
      ? arrangedWordMarks({ expected: correctWords, placed: placedWords.map(({ word }) => word) })
      : null;

  function mark(index: number) {
    if (!result || result.checked === false) {
      return;
    }

    return marks && !marks[index] ? "incorrect" : "correct";
  }

  const empty = placedWords.length === 0;

  // The hint, read out only, is the interface's, so only placed words take the tiles' language and direction.
  return (
    <div
      aria-label={t("Your answer")}
      className="border-border flex min-h-16 flex-wrap items-start gap-2 border-b pb-3"
      data-arrives={arrives ? "" : undefined}
      data-bar-anchor=""
      data-slot="word-answer"
      dir={language && !empty ? getTextDirection(language) : undefined}
      lang={empty ? undefined : language}
      role="group"
    >
      {empty ? (
        <>
          <EmptyTile romanized={romanized} />
          {!isLocked && <p className="sr-only">{t("Pick words to build your answer")}</p>}
        </>
      ) : (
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
        ))
      )}
    </div>
  );
}

export function ArrangeWordsAnswerArea(props: AnswerAreaProps) {
  const drag = answerDrag.useModule({ enabled: useIsMounted() });
  return drag ? <drag.DraggableAnswerArea {...props} /> : <AnswerWords {...props} />;
}
