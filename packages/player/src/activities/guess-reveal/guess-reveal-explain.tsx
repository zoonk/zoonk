"use client";

import { evaluateFormula } from "@zoonk/core/library/activities/expression/evaluate-expression";
import { useFormatNumber } from "@zoonk/learn/_utils/use-format-number";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { cn } from "@zoonk/ui/lib/utils";
import { ACTIVITY_CARD_CLASS } from "../_components/activity-canvas";
import { ActivityGuessComparison } from "../_components/activity-guess-comparison";
import { ActivityHintRow } from "../_components/activity-hint";
import { computeActivityValue } from "../_utils/compute-activity-value";
import { type ActivityCheckedProps } from "../activity-renderer";

type GuessRevealProps = ActivityCheckedProps<"guessReveal">;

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

/** How far the guess was, how the real value is worked out, and what to take from it. */
export function GuessRevealExplain({ answer, content, isCorrect }: GuessRevealProps) {
  const { fields } = content;
  const actual = computeActivityValue(content);
  const guess = answer?.kind === "numeric" ? answer.value : null;

  return (
    <div className="flex flex-col gap-3" data-slot="activity-explain">
      {actual !== null && guess !== null && (
        <ActivityGuessComparison
          actual={actual}
          guess={guess}
          isCorrect={isCorrect}
          unit={fields.unit}
        />
      )}

      {fields.truth.kind === "computed" && <GuessWorkings workings={fields.truth.workings} />}

      {fields.comparison && (
        <p className="text-sm leading-snug">
          <LessonRichText text={fields.comparison} />
        </p>
      )}

      <ActivityHintRow>
        <LessonRichText text={fields.takeaway} />
      </ActivityHintRow>
    </div>
  );
}
