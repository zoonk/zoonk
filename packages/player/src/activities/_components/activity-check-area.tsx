"use client";
import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { NumericAnswerField } from "@zoonk/learn/questions/numeric-answer-field";
import { cn } from "@zoonk/ui/lib/utils";
import { getUnitPosition } from "@zoonk/utils/math-answer";
import { useId } from "react";
import { useLessonPlayer } from "../../lesson/lesson-player-context";
import { asksItsQuestion } from "../_utils/hands-on-tools";
import { useAnswerOnTouch } from "../_utils/use-answer-on-touch";
import { type ActivityStepProps } from "../activity-renderer";
import { ActivityCheckQuestion } from "./activity-check-question";
import { ActivityChoiceCheck } from "./activity-choice-check";

export function numericValue(answer: ActivityStepProps["answer"]): number | undefined {
  return answer?.kind === "numeric" ? answer.value : undefined;
}

function numericResult(isCorrect: boolean | null) {
  if (isCorrect === null) {
    return null;
  }

  return isCorrect ? "correct" : "wrong";
}

/** The question a tool asks about what it showed, under it: options to tap or a number to type. */
export function ActivityCheckArea({
  answer,
  className,
  content,
  isCorrect,
  maximumFractionDigits,
  missed,
  onAnswerChange,
  phase,
  places,
}: Pick<
  ActivityStepProps,
  "answer" | "content" | "isCorrect" | "missed" | "onAnswerChange" | "phase"
> & { className?: string; maximumFractionDigits?: number; places: number | null }) {
  const { check } = content;
  const locale = useAppLocale();
  const questionId = useId();
  const { actions } = useLessonPlayer();
  const answerOnTouch = useAnswerOnTouch({ answer, content, onAnswerChange });
  const isAsked = asksItsQuestion(content);

  if (check.kind === "choice") {
    return (
      <ActivityChoiceCheck
        answer={answer}
        check={check}
        className={className}
        hidesQuestion={isAsked}
        missed={missed}
        onAnswerChange={answerOnTouch}
        phase={phase}
      />
    );
  }

  if (check.kind === "numeric") {
    const value = numericValue(answer) ?? null;

    const result = phase === "checked" ? numericResult(isCorrect) : null;

    return (
      <div className={cn("flex flex-col gap-3", className)} data-slot="activity-numeric-check">
        <ActivityCheckQuestion className={isAsked ? "sr-only" : undefined} id={questionId}>
          {check.question}
        </ActivityCheckQuestion>
        <NumericAnswerField
          entry={places === null ? null : { kind: "decimals", places }}
          labelledBy={questionId}
          locked={phase === "checked"}
          maximumFractionDigits={maximumFractionDigits}
          onChange={(number) =>
            onAnswerChange(number === null ? null : { kind: "numeric", value: number })
          }
          onSubmit={actions.check}
          result={result}
          unit={
            check.unit
              ? {
                  position: getUnitPosition({ language: locale, unit: check.unit }),
                  symbol: check.unit,
                }
              : null
          }
          value={value}
        />
      </div>
    );
  }

  return null;
}
