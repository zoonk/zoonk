"use client";

import { type CheckpointQuestion } from "@zoonk/core/checkpoints/checkpoint-contract";
import { useAnswerFeel } from "../_components/answer-feel";
import { ChoiceRows } from "../session/question-block/choice-question";
import { type CheckpointAnswer } from "./checkpoint-duel-state";

type Verdict = { isCorrect: boolean } | null;

/** A wrong pick never reveals the right one until the end. */
export function CheckpointOptions({
  locked,
  onSelect,
  question,
  selected,
  verdict,
}: {
  locked: boolean;
  onSelect: (answer: CheckpointAnswer | null) => void;
  question: CheckpointQuestion;
  selected: CheckpointAnswer | null;
  verdict: Verdict;
}) {
  const { onPick } = useAnswerFeel();
  const picked = selected && "selectedIndex" in selected ? [selected.selectedIndex] : [];

  return (
    <ChoiceRows
      disabled={locked || verdict !== null}
      onPick={(index) => {
        onPick();
        onSelect(picked[0] === index ? null : { selectedIndex: index });
      }}
      options={question.options ?? []}
      picked={picked}
      result={verdict ? { correct: verdict.isCorrect ? picked : [], picked } : null}
    />
  );
}
