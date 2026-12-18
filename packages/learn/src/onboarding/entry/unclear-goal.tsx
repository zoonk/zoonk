"use client";

import { MAX_GOAL_PROMPT_LENGTH } from "@zoonk/core/goals/goal-input-limits";
import { type UnclearReason } from "@zoonk/utils/goal-clarification";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { StepForm } from "../steps/step-form";
import { GOAL_PANEL_CLASS, GoalFieldLabel, GoalFieldText } from "./goal-field";
import { useClarification } from "./use-clarification";

/** A goal that can't be read: the learner's own words stay in the box, to finish, not retype. */
export function UnclearGoal({
  goal,
  onAnswer,
  reason,
}: {
  goal: string;
  onAnswer: (words: string) => void;
  reason?: UnclearReason;
}) {
  const { title, description } = useClarification(reason);
  const t = useExtracted();
  const fieldId = useId();
  const [words, setWords] = useState(goal);
  const trimmed = words.trim();

  return (
    <StepForm
      canContinue={trimmed.length > 0 && trimmed !== goal.trim()}
      description={description}
      onContinue={() => onAnswer(trimmed)}
      pending={false}
      title={title}
    >
      <div className={`${GOAL_PANEL_CLASS} flex min-h-28 flex-wrap items-start gap-x-1 p-3`}>
        <GoalFieldLabel htmlFor={fieldId}>{t("I want to")}</GoalFieldLabel>
        <div className="min-w-0 grow basis-3/5">
          <GoalFieldText
            autoFocus
            id={fieldId}
            maxLength={MAX_GOAL_PROMPT_LENGTH}
            onChange={(event) => setWords(event.target.value)}
            onFocus={({ target }) =>
              target.setSelectionRange(target.value.length, target.value.length)
            }
            value={words}
          />
        </div>
      </div>
    </StepForm>
  );
}
