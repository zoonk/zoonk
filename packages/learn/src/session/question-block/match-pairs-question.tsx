"use client";

import { MAX_MATCH_MISSES } from "@zoonk/core/sessions/answer-limits";
import { BottomBarBand } from "@zoonk/ui/components/bottom-bar-band";
import { useRef } from "react";
import { MatchBoard } from "../../_components/match-board";
import { MatchEntry } from "../../_components/match-entry";
import { useFirstMatchLabel } from "../../_components/match-misses";
import {
  focusQuestionMainAction,
  useFocusMainActionWhenComplete,
} from "../../_components/question-actions";
import {
  type MatchBoardAnswer,
  type MatchSide,
  useMatchBoard,
} from "../../_components/use-match-board";
import { ItemLine } from "../../questions/item-text";
import { useSpokenText } from "../../rich-text/use-spoken-text";

/**
 * With `answerKey` (a learning question) each pair is checked as it's made and the last one sends
 * the answer through `onSubmit`, wrong tries included; without it (a test) the host gets the pairs
 * once all are made, null before, and grades them on Check. `revealed` is the answer to a board
 * the learner didn't finish ("I don't know yet").
 */
export function MatchPairsQuestion({
  initialMatches,
  answerKey,
  corrections,
  disabled,
  left,
  onChange,
  onSubmit,
  revealed,
  right,
}: {
  initialMatches?: number[];
  answerKey?: readonly number[] | null;
  corrections?: MatchBoardAnswer["misses"];
  disabled: boolean;
  left: readonly string[];
  onChange: (answer: MatchBoardAnswer | { matches: number[] } | null) => void;
  onSubmit: (answer: MatchBoardAnswer) => void;
  revealed: readonly number[] | null;
  right: readonly string[];
}) {
  const spoken = useSpokenText();
  const firstMatch = useFirstMatchLabel();
  const listRef = useRef<HTMLDivElement>(null);
  const text = (side: MatchSide, index: number) => (side === "left" ? left : right)[index] ?? "";

  function correction(side: MatchSide, card: number) {
    const index = side === "left" ? card : (answerKey?.indexOf(card) ?? -1);
    const partner = answerKey?.[index];
    return partner === undefined ? null : `${text("left", index)} → ${text("right", partner)}`;
  }

  const board = useMatchBoard({
    disabled,
    explainMiss: (attempt, side) => spoken.inline(correction(side, attempt[side]) ?? ""),
    finished: initialMatches ? { pairs: initialMatches } : undefined,
    isPair: answerKey ? (attempt) => answerKey[attempt.left] === attempt.right : undefined,
    leftCount: left.length,
    onChange: (matches) => onChange(matches ? { matches } : null),
    onComplete: ({ matches, misses }) => {
      const answer = { matches, misses: misses.slice(0, MAX_MATCH_MISSES) };
      onChange(answer);
      onSubmit(answer);
      focusQuestionMainAction();
    },
    reveal: answerKey ? revealed : null,
    rightCount: right.length,
    say: (side, index) => spoken.inline(text(side, index)),
  });

  const note =
    board.missed && board.selected && !board.solved
      ? correction(board.selected.side, board.selected.index)
      : null;

  useFocusMainActionWhenComplete({ complete: board.complete, containerRef: listRef });

  return (
    <div ref={listRef}>
      <MatchBoard
        leftCount={left.length}
        renderCard={(side, index) => {
          const entry = board.entry(side, index);

          const miss =
            side === "right"
              ? corrections?.find((attempt) => answerKey?.[attempt.left] === index)
              : null;

          const guess = miss && right[miss.right];

          const label =
            miss && guess
              ? `${entry.label}. ${firstMatch} ${spoken.inline(text("left", miss.left))} → ${spoken.inline(guess)}`
              : entry.label;

          return (
            <MatchEntry {...entry} label={label}>
              <ItemLine text={text(side, index)} />
              {guess && <del className="text-destructive block text-sm">{guess}</del>}
            </MatchEntry>
          );
        }}
        rightCount={right.length}
        solved={board.solved}
      />
      {note && (
        <BottomBarBand tone="neutral">
          <div aria-hidden="true" className="text-foreground text-sm leading-relaxed">
            <ItemLine text={note} />
          </div>
        </BottomBarBand>
      )}
      <p aria-live="polite" className="sr-only">
        {board.announcement}
      </p>
    </div>
  );
}
