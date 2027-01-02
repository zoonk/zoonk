"use client";

import { parseStepContent } from "@zoonk/core/library/steps/contract/step-contract";
import { checkSingleMatchPair } from "@zoonk/core/player/contracts/check-answer";
import { type SerializedStep } from "@zoonk/core/player/contracts/prepare-lesson-data";
import { MAX_MATCH_COLUMNS_MISTAKES } from "@zoonk/core/sessions/answer-limits";
import { MatchBoard } from "@zoonk/learn/_components/match-board";
import { MatchEntry } from "@zoonk/learn/_components/match-entry";
import { MatchMisses } from "@zoonk/learn/_components/match-misses";
import { QuestionPages } from "@zoonk/learn/_components/question-pages";
import { useMatchBoard } from "@zoonk/learn/_components/use-match-board";
import { isolateRightToLeft } from "@zoonk/utils/right-to-left";
import { stripWrappingQuotes } from "@zoonk/utils/string";
import { useExtracted } from "next-intl";
import { use, useId, useMemo } from "react";
import { ActivityCanvas } from "../activities/_components/activity-canvas";
import { BoardMissesContext } from "../lesson/feedback/board-misses";
import { useCheckWhenAnswered } from "../lesson/use-check-when-answered";
import { usePlayerInteractionState } from "../player-context";
import { type SelectedAnswer } from "../step-answer";
import { QuestionText } from "./question-text";
import { InteractiveStepLayout } from "./step-layouts";

type Pair = { left: string; right: string };

/** A finished board's pairs, by each card's place in its column. */
function placesOf({
  left,
  pairs,
  right,
}: {
  left: readonly string[];
  pairs: readonly Pair[];
  right: readonly string[];
}): number[] {
  const places = left.map(() => -1);
  const usedRight = new Set<number>();

  for (const pair of pairs) {
    const leftIndex = left.findIndex((label, index) => label === pair.left && places[index] === -1);

    const rightIndex = right.findIndex(
      (label, index) => label === pair.right && !usedRight.has(index),
    );

    if (leftIndex !== -1 && rightIndex !== -1) {
      places[leftIndex] = rightIndex;
      usedRight.add(rightIndex);
    }
  }

  return places;
}

export function MatchColumnsStep({
  onSelectAnswer,
  revealed,
  selectedAnswer,
  step,
}: {
  onSelectAnswer: (answer: SelectedAnswer | null) => void;
  revealed: boolean;
  selectedAnswer?: SelectedAnswer;
  step: SerializedStep;
}) {
  const content = useMemo(() => parseStepContent("matchColumns", step.content), [step.content]);
  const t = useExtracted();
  const questionId = useId();
  const interactionState = usePlayerInteractionState();
  const answered = selectedAnswer?.kind === "matchColumns" ? selectedAnswer : null;
  const checkWhenAnswered = useCheckWhenAnswered(answered !== null);
  const showMisses = use(BoardMissesContext);
  const left = content.pairs.map((pair) => pair.left);
  const right = step.matchColumnsRightItems;

  const text = (side: "left" | "right", index: number) =>
    (side === "left" ? left : right)[index] ?? "";

  const cardText = (side: "left" | "right", index: number) =>
    stripWrappingQuotes(text(side, index));

  const cardLine = (side: "left" | "right", index: number) =>
    isolateRightToLeft(cardText(side, index));

  const board = useMatchBoard({
    disabled: answered !== null || revealed,
    finished: answered
      ? { pairs: placesOf({ left, pairs: answered.userPairs, right }) }
      : undefined,
    isPair: (attempt) =>
      checkSingleMatchPair(content, {
        left: text("left", attempt.left),
        right: text("right", attempt.right),
      }),
    keys: interactionState !== "paused",
    leftCount: left.length,
    onComplete: ({ matches, misses }) => {
      showMisses?.(<MatchMisses misses={misses} renderCard={cardLine} />);
      checkWhenAnswered();

      onSelectAnswer({
        kind: "matchColumns",
        mistakes: Math.min(misses.length, MAX_MATCH_COLUMNS_MISTAKES),
        userPairs: matches.map((place, index) => ({
          left: text("left", index),
          right: text("right", place),
        })),
      });
    },
    reveal: revealed ? placesOf({ left, pairs: content.pairs, right }) : null,
    rightCount: right.length,
    say: cardText,
  });

  return (
    <InteractiveStepLayout>
      <QuestionPages
        support={
          <div id={questionId}>
            <QuestionText>{content.question ?? t("Match the pairs.")}</QuestionText>
          </div>
        }
      >
        <ActivityCanvas labelId={questionId}>
          <MatchBoard
            leftCount={left.length}
            renderCard={(side, index) => (
              <MatchEntry {...board.entry(side, index)}>{cardLine(side, index)}</MatchEntry>
            )}
            rightCount={right.length}
            solved={board.solved}
          />
        </ActivityCanvas>

        <p aria-live="polite" className="sr-only">
          {board.announcement}
        </p>
      </QuestionPages>
    </InteractiveStepLayout>
  );
}
