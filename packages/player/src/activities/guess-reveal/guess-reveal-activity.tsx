"use client";

import { checkActivityAnswer } from "@zoonk/core/library/activities/activity-answers";
import { evaluateFormula } from "@zoonk/core/library/activities/expression/evaluate-expression";
import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { cn } from "@zoonk/ui/lib/utils";
import { ACTIVITY_CARD_CLASS } from "../_components/activity-canvas";
import { ActivityGuessReveal } from "../_components/activity-guess-reveal";
import { ActivityTip } from "../_components/activity-tip";
import { computeActivityValue } from "../_utils/compute-activity-value";
import { type ActivityRendererProps } from "../activity-renderer";

type GuessRevealProps = ActivityRendererProps<"guessReveal">;

type Workings = Extract<
  GuessRevealProps["content"]["fields"]["truth"],
  { kind: "computed" }
>["workings"];

function GuessWorkings({ workings }: { workings: Workings }) {
  const format = useFormatNumber();

  return (
    <ul
      className={cn(ACTIVITY_CARD_CLASS, "grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm")}
      data-slot="guess-workings"
    >
      {workings.map((working) => {
        const value = evaluateFormula(working.expression);

        return (
          <li className="col-span-2 grid grid-cols-subgrid" key={working.label}>
            <span
              className="text-end font-mono font-medium tabular-nums"
              data-slot="guess-working-value"
            >
              {value.ok ? format(value.value) : ""}
            </span>
            <span className="text-muted-foreground" data-slot="guess-working-label">
              {working.label}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

export function GuessRevealActivity({
  answer,
  content,
  labelId,
  onAnswerChange,
  phase,
}: GuessRevealProps) {
  const { fields } = content;

  return (
    <ActivityGuessReveal
      actual={computeActivityValue(content)}
      guess={answer?.kind === "numeric" ? answer.value : null}
      isChecked={phase === "checked"}
      isCorrect={answer !== null && checkActivityAnswer(content, answer)}
      labelId={labelId}
      onGuessChange={(value) => onAnswerChange({ kind: "numeric", value })}
      scale={fields}
      unit={fields.unit}
    >
      {fields.truth.kind === "computed" && <GuessWorkings workings={fields.truth.workings} />}

      {fields.comparison && (
        <p className="text-sm leading-snug">
          <LessonRichText text={fields.comparison} />
        </p>
      )}

      <ActivityTip text={fields.takeaway} />
    </ActivityGuessReveal>
  );
}
