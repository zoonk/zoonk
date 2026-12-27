"use client";
import { MatchBoard } from "@zoonk/learn/_components/match-board";
import { MatchEntry } from "@zoonk/learn/_components/match-entry";
import { type MatchTry, useMatchBoard } from "@zoonk/learn/_components/use-match-board";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { useSpokenText } from "@zoonk/learn/rich-text/use-spoken-text";
import { useExtracted } from "next-intl";
import { z } from "zod";
import { TryResult } from "../../lesson/feedback/try-result";
import { useCheckWhenAnswered } from "../../lesson/use-check-when-answered";
import { usePlayerInteractionState } from "../../player-context";
import { ActivityCanvas, ActivityTextAlternative } from "../_components/activity-canvas";
import { ToolHand } from "../_components/tool-hand";
import { usePracticeProgress } from "../_sandbox/practice-hints";
import { isHandsOn } from "../_utils/hands-on-tools";
import { usePracticeState } from "../_utils/use-practice-state";
import { type ActivityRendererProps } from "../activity-renderer";
import { arrangeMatchColumns } from "./match-pairs-columns";
import { boardFromAnswer, matchAnswer } from "./match-pairs-progress";

const boardSchema = z
  .object({
    misses: z.array(z.object({ left: z.int(), right: z.int() })).optional(),
    pairs: z.array(z.int()),
  })
  .optional();

/** One card on the left, then one on the right. */
const HAND_WAY = [
  { x: 0, y: 0 },
  { x: 170, y: 60 },
] as const;

type MatchPairsProps = ActivityRendererProps<"matchPairs">;

export function MatchPairsActivity({
  answer,
  content,
  labelId,
  onAnswerChange,
  phase,
}: MatchPairsProps) {
  const t = useExtracted();
  const columns = arrangeMatchColumns(content.fields);
  const { left, right } = columns;
  const isChecked = phase === "checked";
  const spoken = useSpokenText();
  const interactionState = usePlayerInteractionState();
  const checkWhenAnswered = useCheckWhenAnswered(answer);
  const cardsOf = (side: "left" | "right") => (side === "left" ? left : right);

  const whyOf = ({ left: leftIndex, right: rightIndex }: MatchTry) =>
    right[rightIndex]?.why ?? left[leftIndex]?.why ?? null;

  const [finished, onProgress] = usePracticeState("board", boardSchema, () =>
    boardFromAnswer(columns, answer),
  );

  const board = useMatchBoard({
    disabled: isChecked,
    explainMiss: (attempt) => {
      const why = whyOf(attempt);
      return why && spoken.inline(why);
    },
    finished,
    isPair: (attempt) => left[attempt.left]?.id === right[attempt.right]?.id,
    keys: interactionState !== "paused",
    leftCount: left.length,
    onComplete: ({ misses }) => {
      checkWhenAnswered();
      // A pair tried on the way to the right one is no mistake.
      onAnswerChange(matchAnswer(columns, isHandsOn(content) ? [] : misses));
    },
    onProgress,
    reveal:
      isChecked && !answer
        ? left.map((card) => right.findIndex((other) => other.id === card.id))
        : null,
    rightCount: right.length,
    say: (side, index) => spoken.inline(cardsOf(side)[index]?.text ?? ""),
  });

  usePracticeProgress(board.paired, Boolean(board.missed));
  const missedWhy = board.missed && whyOf(board.missed);

  return (
    <ActivityCanvas className="gap-4" labelId={labelId}>
      <div className="relative">
        <MatchBoard
          label={t("Cards to match")}
          leftCount={left.length}
          renderCard={(side, index) => (
            <MatchEntry {...board.entry(side, index)}>
              <LessonRichText text={cardsOf(side)[index]?.text ?? ""} />
            </MatchEntry>
          )}
          rightCount={right.length}
          solved={board.solved}
        />
        {phase === "answering" && finished === undefined && !board.selected && (
          <ToolHand isChoice className="top-8 left-1/4" through={HAND_WAY} />
        )}
      </div>

      {phase === "answering" && board.missed && (
        <TryResult line={missedWhy ?? content.practice?.hints.at(-1)?.text} />
      )}

      <p aria-live="polite" className="sr-only">
        {board.announcement}
      </p>

      <ActivityTextAlternative>
        {t(
          "Two columns of cards. Pick a card on the left and one on the right to match them. {matched, plural, one {# of {total} pairs matched.} other {# of {total} pairs matched.}}",
          { matched: board.paired, total: String(left.length) },
        )}
      </ActivityTextAlternative>
    </ActivityCanvas>
  );
}
