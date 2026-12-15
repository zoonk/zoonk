"use client";

import { MAX_GOAL_PROMPT_LENGTH } from "@zoonk/core/goals/goal-input-limits";
import { MAX_ONBOARDING_ANSWER_LENGTH } from "@zoonk/core/view-models/onboarding/onboarding-limits";
import { type UnclearReason } from "@zoonk/utils/goal-clarification";
import { MessageCircleQuestionIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { StepForm } from "../steps/step-form";
import { TextField } from "../steps/text-field";
import { OUTCOME_ICON_CLASS, TypedGoal } from "./goal-outcomes";
import { useClarification } from "./use-clarification";

/** An answer joins the goal on a line of its own, so together they still fit one goal's words. */
function answerRoom(goal: string) {
  return Math.max(
    Math.min(MAX_ONBOARDING_ANSWER_LENGTH, MAX_GOAL_PROMPT_LENGTH - goal.length - 1),
    1,
  );
}

/** The learner answers here, and the answer is read with their goal as one more line of it. */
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
  const [answer, setAnswer] = useState("");
  const trimmed = answer.trim();

  return (
    <StepForm
      canContinue={trimmed.length > 0}
      description={description}
      lead={
        <>
          <TypedGoal goal={goal} />
          <span aria-hidden="true" className={OUTCOME_ICON_CLASS}>
            <MessageCircleQuestionIcon />
          </span>
        </>
      }
      onContinue={() => onAnswer(`${goal}\n${trimmed}`)}
      pending={false}
      title={title}
    >
      <TextField
        hideLabel
        label={title}
        maxLength={answerRoom(goal)}
        onChange={setAnswer}
        placeholder={t("Your answer")}
        value={answer}
      />
    </StepForm>
  );
}
