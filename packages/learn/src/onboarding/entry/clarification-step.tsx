"use client";
import { MAX_CLARIFICATION_ANSWER_LENGTH } from "@zoonk/core/goals/goal-clarifications";
import { MAX_GOAL_PROMPT_LENGTH } from "@zoonk/core/goals/goal-input-limits";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { ChoiceList } from "../choice-list";
import { type GoalError } from "../goal-errors";
import { StepForm } from "../steps/step-form";
import { TextField } from "../steps/text-field";
import { GoalErrorAlert } from "./goal-error";

export function ClarificationStep({
  choices,
  initial,
  question,
  onAnswer,
  pending,
  error,
  signUpHref,
}: {
  choices: string[];
  initial: string;
  question: string;
  onAnswer: (answer: string) => void;
  pending: boolean;
  error: GoalError | null;
  signUpHref: string;
}) {
  const t = useExtracted();
  const title = question || t("What do you want to learn?");

  const custom = initial ? "" : null;
  const [picked, setPicked] = useState<string | null>(choices.includes(initial) ? initial : custom);

  const [words, setWords] = useState(choices.includes(initial) ? "" : initial);
  const answer = choices.length === 0 || picked === "" ? words.trim() : (picked ?? "");

  const field = (
    <TextField
      label={choices.length === 0 ? title : t("In your own words")}
      hideLabel={choices.length === 0}
      maxLength={question ? MAX_CLARIFICATION_ANSWER_LENGTH : MAX_GOAL_PROMPT_LENGTH}
      value={words}
      onChange={setWords}
    />
  );

  return (
    <StepForm
      title={title}
      canContinue={answer.length > 0 && (Boolean(question) || answer !== initial.trim())}
      pending={pending}
      onContinue={() => onAnswer(answer)}
      notice={error && <GoalErrorAlert error={error} signUpHref={signUpHref} />}
    >
      {choices.length === 0 ? (
        field
      ) : (
        <ChoiceList
          label={title}
          choices={[
            ...choices.map((label) => ({ label, value: label })),
            { after: picked === "" ? field : undefined, label: t("Something else"), value: "" },
          ]}
          onChange={setPicked}
          readOnly={pending}
          value={picked}
        />
      )}
    </StepForm>
  );
}
