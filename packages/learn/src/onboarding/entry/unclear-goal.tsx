"use client";

import { MAX_GOAL_PROMPT_LENGTH } from "@zoonk/core/goals/goal-input-limits";
import { MAX_ONBOARDING_ANSWER_LENGTH } from "@zoonk/core/view-models/onboarding/onboarding-limits";
import { Textarea } from "@zoonk/ui/components/textarea";
import { type UnclearReason } from "@zoonk/utils/goal-clarification";
import { MessageCircleQuestionIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { StepForm } from "../steps/step-form";
import { TextField } from "../steps/text-field";
import { OUTCOME_ICON_CLASS } from "./goal-outcomes";
import { TypedGoal } from "./typed-goal";
import { useClarification } from "./use-clarification";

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
  const editing = goal.length + 1 + MAX_ONBOARDING_ANSWER_LENGTH > MAX_GOAL_PROMPT_LENGTH;
  const [answer, setAnswer] = useState(editing ? goal : "");
  const trimmed = answer.trim();

  return (
    <StepForm
      canContinue={trimmed.length > 0 && (!editing || trimmed !== goal)}
      description={description}
      lead={
        <>
          {!editing && <TypedGoal goal={goal} />}
          <span aria-hidden="true" className={OUTCOME_ICON_CLASS}>
            <MessageCircleQuestionIcon />
          </span>
        </>
      }
      onContinue={() => onAnswer(editing ? trimmed : `${goal}\n${trimmed}`)}
      pending={false}
      title={title}
    >
      {editing ? (
        <Textarea
          aria-label={title}
          autoFocus
          className="max-h-48"
          maxLength={MAX_GOAL_PROMPT_LENGTH}
          onChange={(event) => setAnswer(event.target.value)}
          value={answer}
        />
      ) : (
        <TextField
          hideLabel
          label={title}
          onChange={setAnswer}
          placeholder={t("Your answer")}
          value={answer}
        />
      )}
    </StepForm>
  );
}
