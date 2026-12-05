"use client";

import { type CheckpointQuestion } from "@zoonk/core/checkpoints/checkpoint-contract";
import { useNumberKeys } from "@zoonk/ui/hooks/use-keyboard";
import { shortcutKeys } from "@zoonk/ui/lib/shortcuts";
import { useAnswerFeel } from "../_components/answer-feel";
import { AnswerOption, AnswerOptionGroup } from "../_components/answer-option";
import { ItemLine } from "../questions/item-text";
import { useTrueFalseLabels } from "../questions/use-true-false-labels";
import { useCheckpointScreen } from "./checkpoint-context";
import { type CheckpointAnswer } from "./checkpoint-duel-state";

type Verdict = { isCorrect: boolean } | null;

function isPicked({ answer, index }: { answer: CheckpointAnswer | null; index: number }) {
  if (!answer) {
    return false;
  }

  if ("selectedIndex" in answer) {
    return answer.selectedIndex === index;
  }

  return "isTrue" in answer && answer.isTrue === (index === 0);
}

function getPickResult(verdict: Verdict) {
  if (!verdict) {
    return null;
  }

  return verdict.isCorrect ? "right" : "wrong";
}

function toAnswer({ format, index }: { format: CheckpointQuestion["format"]; index: number }) {
  return format === "trueFalse" ? { isTrue: index === 0 } : { selectedIndex: index };
}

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
  const { checkpoint } = useCheckpointScreen();
  const { onPick } = useAnswerFeel();
  const { answerLabel } = useTrueFalseLabels(checkpoint.trueFalseLabels);
  const isLocked = locked || verdict !== null;

  const labels =
    question.format === "trueFalse"
      ? [answerLabel(true), answerLabel(false)]
      : (question.options ?? []);

  function pick(index: number): false | undefined {
    if (isLocked || index >= labels.length) {
      return false;
    }

    const answer = toAnswer({ format: question.format, index });
    onPick();
    onSelect(isPicked({ answer: selected, index }) ? null : answer);
    return undefined;
  }

  useNumberKeys({ count: labels.length, enabled: !isLocked, onPick: pick });

  return (
    <AnswerOptionGroup>
      {labels.map((label, index) => {
        const picked = isPicked({ answer: selected, index });
        const result = picked ? getPickResult(verdict) : null;

        return (
          <AnswerOption
            aria-keyshortcuts={shortcutKeys("pick", index)}
            disabled={isLocked}
            key={label}
            marker={index + 1}
            onClick={() => pick(index)}
            picked={picked}
            result={result}
          >
            <ItemLine text={label} />
          </AnswerOption>
        );
      })}
    </AnswerOptionGroup>
  );
}
