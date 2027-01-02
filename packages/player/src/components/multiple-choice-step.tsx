"use client";

import { parseStepContent } from "@zoonk/core/library/steps/contract/step-contract";
import { type SerializedStep } from "@zoonk/core/player/contracts/prepare-lesson-data";
import { getTextDirection } from "@zoonk/utils/right-to-left";
import { keepSpacedMarks } from "@zoonk/utils/spaced-marks";
import { usePromptAudio } from "../player-audio-context";
import { type SelectedAnswer, type StepResult } from "../step-answer";
import { ChoiceStepLayout } from "./choice-step-layout";
import { PlayerChoiceSceneOptionText } from "./player-choice-scene";
import { PromptAudioInline } from "./prompt-audio-button";
import { RomanizationText } from "./romanization-text";

/**
 * What a language lesson has the learner read, in the language itself: a short text with a question
 * under it, or, with no question, one word to make out by its signs.
 */
function TextToRead({
  asked,
  children,
  language,
}: {
  asked: boolean;
  children: string;
  language: string;
}) {
  const audio = usePromptAudio();

  return (
    <div className="flex flex-col gap-2" data-slot="text-to-read">
      <p
        className={asked ? "text-lg leading-relaxed" : "text-readout text-5xl leading-tight"}
        dir={getTextDirection(language)}
        lang={language}
      >
        {keepSpacedMarks(children)}
      </p>

      {audio && (
        <div className="-ms-2 flex items-center">
          <PromptAudioInline audio={audio} />
        </div>
      )}
    </div>
  );
}

export function MultipleChoiceStep({
  language,
  onSelectAnswer,
  result,
  selectedAnswer,
  step,
}: {
  /** The language a lesson practices, which its text is written in; null in any other lesson. */
  language: string | null;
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
        content: option.romanization && (
          <>
            <PlayerChoiceSceneOptionText>{option.text}</PlayerChoiceSceneOptionText>
            <br />
            <RomanizationText>{option.romanization}</RomanizationText>
          </>
        ),
        isCorrect: option.isCorrect,
        key: option.id,
        text: option.text,
      }))}
      question={content.question}
      reading={
        language && content.context ? (
          <TextToRead asked={Boolean(content.question)} language={language}>
            {content.context}
          </TextToRead>
        ) : undefined
      }
      selectedKey={selectedOptionId}
    />
  );
}
