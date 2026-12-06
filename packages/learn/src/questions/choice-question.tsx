"use client";

import { type ChapterTestOutResult } from "@zoonk/core/learner/test-out/get-chapter-test-out";
import { type TrueFalseLabels } from "@zoonk/core/library/exams/true-false-labels";
import { BottomBarBand } from "@zoonk/ui/components/bottom-bar-band";
import { useNumberKeys } from "@zoonk/ui/hooks/use-keyboard";
import { shortcutKeys } from "@zoonk/ui/lib/shortcuts";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { useAnswerFeel } from "../_components/answer-feel";
import { AnswerOption, AnswerOptionGroup } from "../_components/answer-option";
import { QuestionTitle } from "../_components/question-title";
import {
  VerdictBar,
  VerdictBarAnswer,
  VerdictBarHeader,
  VerdictBarReason,
  VerdictBarVerdict,
} from "../_components/verdict-bar";
import { ItemLine, ItemSupport } from "./item-text";
import { PickRule, isCompletePick, isMultiPick, togglePick } from "./pick-rule";
import { useTrueFalseLabels } from "./use-true-false-labels";

/** Never says which answer is right. */
export type ChoiceQuestionView = Extract<
  ChapterTestOutResult,
  { status: "ready" }
>["testOut"]["questions"][number];

export type ChoiceAnswer =
  | { dontKnow: true }
  | { isTrue: boolean }
  | { selectedIndex: number }
  | { selectedIndexes: number[] };

export type ChoiceFeedback = {
  correctAnswer: { isTrue: boolean } | { selectedIndex: number } | { selectedIndexes: number[] };
  explanation: string | null;
  isCorrect: boolean;
};

type Option = { answer: ChoiceAnswer; key: string; label: string };

function useOptions({
  question,
  trueFalseLabels,
}: {
  question: ChoiceQuestionView;
  trueFalseLabels: TrueFalseLabels;
}): Option[] {
  const { answerLabel } = useTrueFalseLabels(trueFalseLabels);

  if (question.format === "trueFalse") {
    return [
      { answer: { isTrue: true }, key: "true", label: answerLabel(true) },
      { answer: { isTrue: false }, key: "false", label: answerLabel(false) },
    ];
  }

  return (question.options ?? []).map((label, index) => ({
    answer: { selectedIndex: index },
    key: String(index),
    label,
  }));
}

function isSame(a: ChoiceAnswer | null, b: ChoiceAnswer): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function picksOption({ answer, index }: { answer: ChoiceAnswer | null; index: number }) {
  if (answer && "selectedIndexes" in answer) {
    return answer.selectedIndexes.includes(index);
  }

  return answer !== null && "selectedIndex" in answer && answer.selectedIndex === index;
}

function getOptionResult({
  feedback,
  index,
  option,
  picked,
}: {
  feedback: ChoiceFeedback | null;
  index: number;
  option: Option;
  picked: boolean;
}) {
  if (!feedback) {
    return null;
  }

  const right =
    isSame(feedback.correctAnswer, option.answer) ||
    picksOption({ answer: feedback.correctAnswer, index });

  if (right) {
    return "right";
  }

  return picked ? "wrong" : null;
}

function usePicks({
  question,
  selected,
}: {
  question: ChoiceQuestionView;
  selected: ChoiceAnswer | null;
}) {
  const initial = selected && "selectedIndexes" in selected ? selected.selectedIndexes : [];
  const [state, setState] = useState({ itemId: question.itemId, picks: initial });

  const current =
    state.itemId === question.itemId ? state : { itemId: question.itemId, picks: initial };

  if (state.itemId !== question.itemId) {
    setState(current);
  }

  return [
    current.picks,
    (picks: number[]) => setState({ itemId: question.itemId, picks }),
  ] as const;
}

function isRight(option: Option, index: number, { correctAnswer }: ChoiceFeedback): boolean {
  if ("selectedIndexes" in correctAnswer) {
    return correctAnswer.selectedIndexes.includes(index);
  }

  return isSame(correctAnswer, option.answer);
}

/**
 * The check's verdict, placed in the host's bar as a lesson's is: the right option on a miss, then
 * the explanation whole, since this question has no Explain to hold the rest.
 */
function ChoiceGrade({ feedback, options }: { feedback: ChoiceFeedback; options: Option[] }) {
  const t = useExtracted();
  const tone = feedback.isCorrect ? "right" : "wrong";

  const right = feedback.isCorrect
    ? ""
    : options
        .filter((option, index) => isRight(option, index, feedback))
        .map((option) => option.label)
        .join("; ");

  return (
    <BottomBarBand arrives tone={tone}>
      <VerdictBar aria-label={t("Answer feedback")} tone={tone}>
        <VerdictBarHeader>
          <VerdictBarVerdict verdict={feedback.isCorrect ? "correct" : "incorrect"} />
        </VerdictBarHeader>

        {right && (
          <VerdictBarAnswer>
            <ItemLine text={right} />
          </VerdictBarAnswer>
        )}

        {feedback.explanation && (
          <VerdictBarReason className="line-clamp-none">
            <ItemLine text={feedback.explanation} />
          </VerdictBarReason>
        )}
      </VerdictBar>
    </BottomBarBand>
  );
}

/**
 * For several picks (`select`), the host gets an answer only once as many as it asks are picked,
 * null before. `translation` is the question in the learner's language, read under it.
 */
export function ChoiceQuestion({
  disabled = false,
  feedback = null,
  onSelect,
  question,
  selected,
  translation,
  trueFalseLabels = "trueFalse",
}: {
  disabled?: boolean;
  feedback?: ChoiceFeedback | null;
  onSelect: (answer: ChoiceAnswer | null) => void;
  question: ChoiceQuestionView;
  selected: ChoiceAnswer | null;
  translation?: string;
  trueFalseLabels?: TrueFalseLabels;
}) {
  const options = useOptions({ question, trueFalseLabels });
  const locked = disabled || feedback !== null;
  const select = question.format === "multipleChoice" ? question.select : null;
  const [picks, setPicks] = usePicks({ question, selected });
  const translationId = useId();
  const { onPick } = useAnswerFeel();

  const isPicked = (option: Option, index: number) =>
    isMultiPick(select) ? picks.includes(index) : isSame(selected, option.answer);

  const choose = (index: number) => {
    const option = options[index];

    if (!option) {
      return;
    }

    onPick();

    if (!isMultiPick(select)) {
      onSelect(option.answer);
      return;
    }

    const next = togglePick(picks, index);
    setPicks(next);
    onSelect(isCompletePick({ picks: next, select }) ? { selectedIndexes: next } : null);
  };

  useNumberKeys({ count: options.length, enabled: !locked, onPick: choose });

  return (
    <div className="flex flex-col gap-4">
      <ItemSupport context={question.context} image={question.image} visual={question.visual} />
      <div className="flex flex-col gap-1">
        <QuestionTitle tabIndex={-1} text={question.question} />
        {translation && (
          <p className="text-muted-foreground" id={translationId}>
            {translation}
          </p>
        )}
      </div>

      {isMultiPick(select) && <PickRule select={select} />}

      <AnswerOptionGroup
        aria-describedby={translation ? translationId : undefined}
        role={isMultiPick(select) ? "group" : "radiogroup"}
      >
        {options.map((option, index) => {
          const picked = isPicked(option, index);
          const result = getOptionResult({ feedback, index, option, picked });

          return (
            <AnswerOption
              aria-keyshortcuts={shortcutKeys("pick", index)}
              disabled={locked}
              key={option.key}
              marker={index + 1}
              onClick={() => choose(index)}
              picked={picked}
              result={result}
              role={isMultiPick(select) ? "checkbox" : "radio"}
            >
              <ItemLine text={option.label} />
            </AnswerOption>
          );
        })}
      </AnswerOptionGroup>

      {feedback && <ChoiceGrade feedback={feedback} options={options} />}
    </div>
  );
}
