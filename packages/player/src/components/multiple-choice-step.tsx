"use client";

import { parseStepContent } from "@zoonk/core/library/steps/contract/step-contract";
import { type SerializedStep } from "@zoonk/core/player/contracts/prepare-lesson-data";
import { type SelectedAnswer, type StepResult } from "../step-answer";
import { ChoiceStepLayout } from "./choice-step-layout";

export function MultipleChoiceStep({
  onSelectAnswer,
  result,
  selectedAnswer,
  step,
}: {
  onSelectAnswer: (answer: SelectedAnswer | null) => void;
  result?: StepResult;
  selectedAnswer?: SelectedAnswer;
  step: SerializedStep;
}) {
  const content = parseStepContent("multipleChoice", step.content);

  const selectedOptionId =
    selectedAnswer?.kind === "multipleChoice" ? selectedAnswer.selectedOptionId : null;

  const handleSelect = (optionId: string) => {
    if (selectedOptionId === optionId) {
      onSelectAnswer(null);
      return;
    }

    onSelectAnswer({ kind: "multipleChoice", selectedOptionId: optionId });
  };

  return (
    <ChoiceStepLayout
      context={content.context}
      image={content.image}
      result={result}
      onSelect={handleSelect}
      options={content.options.map((option) => ({
        isCorrect: option.isCorrect,
        key: option.id,
        text: option.text,
      }))}
      question={content.question}
      selectedKey={selectedOptionId}
    />
  );
}
