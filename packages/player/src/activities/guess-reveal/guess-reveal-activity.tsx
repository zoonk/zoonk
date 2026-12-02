"use client";

import { ActivityGuessReveal } from "../_components/activity-guess-reveal";
import { computeActivityValue } from "../_utils/compute-activity-value";
import { type ActivityRendererProps } from "../activity-renderer";

type GuessRevealProps = ActivityRendererProps<"guessReveal">;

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
      labelId={labelId}
      onGuessChange={(value) => onAnswerChange({ kind: "numeric", value })}
      scale={fields}
      unit={fields.unit}
    />
  );
}
