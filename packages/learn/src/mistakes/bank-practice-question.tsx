"use client";

import { type TrueFalseLabels } from "@zoonk/core/library/exams/true-false-labels";
import { useMemo } from "react";
import { ItemPages } from "../_components/question-pages";
import { QuestionTitle } from "../_components/question-title";
import { ItemSetStimulus } from "../questions/item-set-stimulus";
import { useSpokenText } from "../rich-text/use-spoken-text";
import { QuestionInputs, drawsOwnTitle } from "../session/question-block/question-view";
import { type PracticeStep as Step, getPracticeAnswer } from "./mistake-practice-state";
import { type useMistakePractice } from "./use-mistake-practice";

type Run = ReturnType<typeof useMistakePractice>;

export function BankPracticeQuestion({
  question,
  run,
  trueFalseLabels,
}: {
  question: NonNullable<Step["question"]>;
  run: Run;
  trueFalseLabels: TrueFalseLabels;
}) {
  const spoken = useSpokenText();
  const runId = useMemo(() => crypto.randomUUID(), []);
  const answer = getPracticeAnswer(run.state);
  const { phase } = run.state;
  const graded = phase.kind === "feedback" ? phase : null;
  const disabled = phase.kind === "checking";

  return (
    <>
      {question.set?.listening && <ItemSetStimulus askedIn={runId} practice set={question.set} />}

      <section aria-label={spoken.blocks(question.question)} className="flex flex-col gap-4">
        <ItemPages
          question={question}
          media={
            question.set &&
            !question.set.listening && (
              <ItemSetStimulus askedIn={runId} practice set={question.set} />
            )
          }
        >
          {!drawsOwnTitle(question.format) && (
            <QuestionTitle muted={graded !== null} text={question.question} />
          )}
          <QuestionInputs
            order={answer && "order" in answer ? answer.order : undefined}
            allowBlank={false}
            disabled={disabled || graded !== null}
            onChange={run.select}
            onSubmit={run.check}
            question={question}
            result={
              graded && !("kind" in graded.answer)
                ? {
                    answer: graded.answer,
                    correctAnswer: graded.feedback.correctAnswer,
                    isCorrect: graded.feedback.isCorrect,
                  }
                : null
            }
            trueFalseLabels={trueFalseLabels}
          />
        </ItemPages>
      </section>
    </>
  );
}
