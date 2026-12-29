"use client";

import { type TestOutResult } from "@zoonk/core/learner/test-out/get-test-out";
import { type TestOutAnswerInput } from "@zoonk/core/learner/test-out/test-out-contract";
import { type TrueFalseLabels } from "@zoonk/core/library/exams/true-false-labels";
import { useEffect, useRef, useState } from "react";
import { Eyebrow } from "../_components/eyebrow";
import {
  QuestionActions,
  QuestionDontKnow,
  QuestionMainAction,
} from "../_components/question-actions";
import { QuestionLead } from "../_components/question-title";
import { AnswersSaveError } from "../_components/save-error";
import { type AnswerSender } from "../mistakes/drill/drill-types";
import { QuestionInputs, drawsOwnTitle } from "../session/question-block/question-view";
import { type StudyQuestionAnswer } from "../session/session-types";

/** Never says which answer is right. */
export type ChoiceQuestionView = Extract<
  TestOutResult,
  { status: "ready" }
>["testOut"]["questions"][number];

export type TestAnswer = TestOutAnswerInput["answer"];

export type ChoiceQuestionAnswer = { answer: TestAnswer; durationMs: number; itemId: string };

export function useQuestionAnswer<Answer = TestAnswer>(question: { itemId: string } | undefined) {
  const itemId = question?.itemId ?? null;

  const [draft, setDraft] = useState<{ answer: Answer | null; itemId: string | null }>({
    answer: null,
    itemId,
  });

  return [
    draft.itemId === itemId ? draft.answer : null,
    (answer: Answer | null) => setDraft({ answer, itemId }),
  ] as const;
}

/**
 * Focuses each new question's title, so Enter sends the pick instead of pressing the button the
 * last one was answered with.
 */
function useFocusNewQuestion(itemId: string | null) {
  const container = useRef<HTMLDivElement>(null);
  const shownId = useRef(itemId);

  useEffect(() => {
    const previous = shownId.current;
    shownId.current = itemId;

    if (!itemId || previous === itemId) {
      return;
    }

    // A background save recovered. Only move on from its busy button if the learner stayed there.
    if (previous === null && !document.activeElement?.matches("[data-slot=question-main-action]")) {
      return;
    }

    container.current
      ?.querySelector<HTMLElement>("[data-slot=question-title]")
      ?.focus({ preventScroll: true });
  }, [itemId]);

  return container;
}

type LeadQuestion = React.ComponentProps<typeof QuestionLead>["question"];

/** `toAnswer` reads what the inputs give as an answer this test takes, or null. */
export function TestQuestionBody<Answer extends StudyQuestionAnswer>({
  hint,
  inputs,
  locked,
  media,
  onAnswer,
  onSelect,
  question,
  selected,
  toAnswer,
  trueFalseLabels,
}: {
  hint?: string | null;
  inputs: React.ComponentProps<typeof QuestionInputs>["question"];
  locked: boolean;
  media: React.ReactNode;
  onAnswer: (answer: Answer) => void;
  onSelect: (answer: Answer | null) => void;
  question: LeadQuestion;
  selected: Answer | null;
  toAnswer: (answer: StudyQuestionAnswer) => Answer | null;
  trueFalseLabels: TrueFalseLabels;
}) {
  const ref = useFocusNewQuestion(locked ? null : question.itemId);

  return (
    <div className="flex flex-col gap-4" ref={ref}>
      {hint && <Eyebrow className="min-w-0">{hint}</Eyebrow>}

      <section className="flex flex-col gap-4" key={question.itemId}>
        <QuestionLead
          media={media}
          question={question}
          title={{ tabIndex: -1 }}
          withTitle={!drawsOwnTitle(inputs.format)}
        >
          <QuestionInputs
            key={selected && "dontKnow" in selected ? "skipped" : "answer"}
            allowBlank={false}
            disabled={locked}
            onChange={(value) => onSelect(value && toAnswer(value))}
            onSubmit={(value) => {
              const sent = toAnswer(value);

              if (sent && !locked) {
                onAnswer(sent);
              }
            }}
            order={selected && "order" in selected ? selected.order : undefined}
            question={inputs}
            result={null}
            title={{ tabIndex: -1 }}
            trueFalseLabels={trueFalseLabels}
          />
        </QuestionLead>
      </section>
    </div>
  );
}

export function TestQuestionFooter({
  failures,
  isLast,
  locked,
  onDontKnow,
  onNext,
  onRetry,
  pending,
  selected,
  sender,
}: {
  /** Saves that failed in a row, an answer's or the finish's, kept for Try again. */
  failures: number;
  isLast: boolean;
  /** A failed save holds the test as it is: only its Try again sends the answers on. */
  locked: boolean;
  onDontKnow: () => void;
  onNext: () => void;
  onRetry: () => void;
  pending: boolean;
  selected: boolean;
  sender: AnswerSender | null;
}) {
  return (
    <>
      {failures > 0 && !pending && <AnswersSaveError failures={failures} onRetry={onRetry} />}
      <QuestionActions>
        <QuestionDontKnow
          busy={pending && sender === "notSure"}
          disabled={locked}
          onPress={onDontKnow}
        />
        <QuestionMainAction
          action={isLast ? "finish" : "next"}
          busy={pending && sender !== "notSure"}
          disabled={locked || !selected}
          onPress={onNext}
        />
      </QuestionActions>
    </>
  );
}
