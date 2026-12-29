"use client";

import { type SerializedStep } from "@zoonk/core/player/contracts/prepare-lesson-data";
import { Eyebrow } from "@zoonk/learn/_components/eyebrow";
import { SoundInBar } from "@zoonk/learn/_components/main-action-slot";
import { SpeechFailedNote } from "@zoonk/learn/speech/speech-parts";
import { segmentLearnerWords } from "@zoonk/utils/string";
import { useExtracted } from "next-intl";
import { useLessonPlayerConfig } from "../lesson/lesson-player-context";
import { type PromptAudio, usePromptAudio } from "../player-audio-context";
import { type SelectedAnswer, type StepResult } from "../step-answer";
import { ArrangeWordsInteraction } from "./arrange-words";
import { PromptAudioButton, PromptAudioControls } from "./prompt-audio-button";
import { QuestionText } from "./question-text";
import { RomanizationText } from "./romanization-text";

/**
 * The sound plays from the top of the question, with a slower take beside it, and again from the
 * bar, where a thumb already is; both stay after the check.
 */
function AudioPrompt({
  audio,
  sentence,
}: {
  audio: PromptAudio | null;
  sentence: NonNullable<SerializedStep["sentence"]>;
}) {
  const { lesson } = useLessonPlayerConfig();
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-3">
      <QuestionText>{t("What do you hear?")}</QuestionText>
      {audio && <PromptAudioControls audio={audio} />}
      {audio?.failed && (
        <SpeechFailedNote
          language={lesson.targetLanguage ?? lesson.language}
          limit={null}
          onRetry={audio.toggle}
          retryLabel={t("Play again")}
          text={sentence.readsItself ? undefined : sentence.sentence}
        />
      )}

      {audio && (
        <SoundInBar>
          <PromptAudioButton audio={audio} variant="icon" />
        </SoundInBar>
      )}
    </div>
  );
}

function TextPrompt({ romanization, sentence }: { romanization: string | null; sentence: string }) {
  const t = useExtracted();

  return (
    <div className="flex flex-col gap-2">
      <Eyebrow>{t("Translate")}</Eyebrow>
      <QuestionText>{sentence}</QuestionText>
      <RomanizationText>{romanization}</RomanizationText>
    </div>
  );
}

export function ListeningStep({
  isLocked,
  onSelectAnswer,
  result,
  selectedAnswer,
  step,
}: {
  isLocked: boolean;
  onSelectAnswer: (answer: SelectedAnswer | null) => void;
  result?: StepResult;
  selectedAnswer?: SelectedAnswer;
  step: SerializedStep;
}) {
  const audio = usePromptAudio();

  if (!step.sentence) {
    return null;
  }

  return (
    <ArrangeWordsInteraction
      answerKind="listening"
      correctWords={segmentLearnerWords(step.sentence.translation)}
      isLocked={isLocked}
      onSelectAnswer={onSelectAnswer}
      result={result}
      selectedAnswer={selectedAnswer}
      wordBankOptions={step.wordBankOptions}
    >
      {audio || step.sentence.readsItself ? (
        <AudioPrompt audio={audio} sentence={step.sentence} />
      ) : (
        <TextPrompt romanization={step.sentence.romanization} sentence={step.sentence.sentence} />
      )}
    </ArrangeWordsInteraction>
  );
}
