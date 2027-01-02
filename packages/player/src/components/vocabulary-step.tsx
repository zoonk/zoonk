"use client";

import { type SerializedStep } from "@zoonk/core/player/contracts/prepare-lesson-data";
import { QuestionPages } from "@zoonk/learn/_components/question-pages";
import { TaughtText } from "@zoonk/learn/language/taught-text";
import { keepSpacedMarks } from "@zoonk/utils/spaced-marks";
import { useExtracted } from "next-intl";
import { usePromptAudio } from "../player-audio-context";
import { PlayerReadScene, PlayerReadSceneBody, PlayerReadSceneStack } from "./player-read-scene";
import { PromptAudioAfterText } from "./prompt-audio-button";
import { RomanizationText } from "./romanization-text";

export function VocabularyStep({
  children,
  language,
  step,
}: {
  children?: React.ReactNode;
  language: string;
  step: SerializedStep;
}) {
  const t = useExtracted();
  const audio = usePromptAudio();
  const word = step.word;

  if (!word) {
    return null;
  }

  const pronunciation = (
    <PlayerReadSceneStack className="gap-2">
      <p className="text-title lg:text-[2.5rem] lg:leading-11">
        <TaughtText language={language}>{keepSpacedMarks(word.word)}</TaughtText>
        {audio && <PromptAudioAfterText audio={audio} />}
      </p>

      <RomanizationText>{word.romanization}</RomanizationText>

      {word.pronunciation && <p className="text-muted-foreground text-sm">{word.pronunciation}</p>}
    </PlayerReadSceneStack>
  );

  return (
    <PlayerReadScene>
      <div
        aria-label={`${t("Vocabulary")}: ${word.word}`}
        role="region"
        className="question-spread:w-full flex flex-col gap-6"
      >
        <QuestionPages support={pronunciation}>
          <PlayerReadSceneBody>{word.translation}</PlayerReadSceneBody>
          {children}
        </QuestionPages>
      </div>
    </PlayerReadScene>
  );
}
