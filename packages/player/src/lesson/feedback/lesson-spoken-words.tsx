"use client";

import { type PlayableSpokenAnswerStep } from "@zoonk/core/lesson-player/playable-lesson";
import { TaughtText } from "@zoonk/learn/language/taught-text";
import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { type Listen, ListenButtons } from "@zoonk/learn/speech/listen-buttons";
import { SoundsLike } from "@zoonk/learn/speech/sounds-like";
import { SpeechFailedNote } from "@zoonk/learn/speech/speech-parts";
import { type SpokenDispute } from "@zoonk/learn/speech/spoken-dispute";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { AudioLinesIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import {
  type LessonStepResult,
  type PlayableLibraryStep,
  type SpokenAnswerHeard,
} from "../lesson-player-types";
import { Transcript } from "./heard-transcript";
import { usePracticeWordAudio } from "./use-practice-word-audio";

type PracticeWord = SpokenAnswerHeard["wordsToPractice"][number];

function PracticeWordButton({
  isSelected,
  language,
  onSelect,
  panelId,
  word,
}: {
  isSelected: boolean;
  language: string;
  onSelect: () => void;
  panelId: string;
  word: PracticeWord;
}) {
  return (
    <button
      aria-controls={panelId}
      aria-pressed={isSelected}
      className={cn(
        "focus-visible:ring-ring/50 me-1.5 inline-block rounded-md px-1 outline-none focus-visible:ring-[3px]",
        "bg-destructive/10 hover:bg-destructive/15",
        isSelected &&
          "bg-destructive/20 forced-fill hover:bg-destructive/20 contrast-more:ring-destructive contrast-more:ring-2",
      )}
      onClick={onSelect}
      type="button"
    >
      <TaughtText language={language}>{word.text}</TaughtText>
      {word.romanization && (
        <span className="text-muted-foreground block text-sm">{word.romanization}</span>
      )}
    </button>
  );
}

function PracticePanel({
  id,
  language,
  listen,
  onReplay,
  word,
}: {
  id: string;
  language: string;
  listen: Listen;
  onReplay?: () => void;
  word: PracticeWord;
}) {
  const t = useExtracted();

  return (
    <div
      aria-label={t("How to say {word}", { word: word.text })}
      className="border-border flex flex-col gap-2 border-s-2 ps-3"
      id={id}
      role="region"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SoundsLike
          language={language}
          respelling={word.respelling}
          romanization={word.romanization}
          word={word.text}
        />
        <span className="flex flex-wrap gap-1.5">
          {onReplay && (
            <Button onClick={onReplay} size="sm" variant="outline">
              <AudioLinesIcon aria-hidden="true" />
              {t("Your answer")}
            </Button>
          )}
          {(word.audioUrl || !word.respelling) && <ListenButtons listen={listen} />}
        </span>
      </div>
      {listen.state.status === "failed" && (
        <SpeechFailedNote
          language={language}
          limit={listen.state.limit}
          onRetry={() => listen.press(listen.pace)}
        />
      )}
      {word.tip && (
        <p className="text-sm leading-relaxed">
          <LessonRichText text={word.tip} />
        </p>
      )}
    </div>
  );
}

export function localTake(dispute: SpokenDispute | null | undefined, visible = true): Blob | null {
  return visible && (dispute?.status === "open" || dispute?.status === "failed")
    ? dispute.audio
    : null;
}

function SpokenWords({
  heard,
  step,
  take,
}: {
  take?: Blob | null;
  heard: SpokenAnswerHeard;
  step: PlayableSpokenAnswerStep;
}) {
  const { language } = step.content;
  const panelId = useId();
  const practice = heard.wordsToPractice;
  const [selected, setSelected] = useState(0);
  const word = practice[selected];

  const audio = usePracticeWordAudio({ language, take });

  const canCompare = word && audio.canCompare(word);

  const select = (index: number) => {
    const next = practice[index];
    setSelected(index);

    if (next) {
      void audio.play(next, "compare");
    }
  };

  return (
    <div className="flex flex-col gap-2" data-slot="lesson-spoken-words">
      <Transcript heard={heard} missed step={step} />
      {(practice.length > 1 || canCompare) && (
        <div className="flex flex-wrap gap-1.5">
          {practice.map((item, index) => (
            <PracticeWordButton
              isSelected={index === selected}
              key={item.text}
              language={language}
              onSelect={() => select(index)}
              panelId={panelId}
              word={item}
            />
          ))}
        </div>
      )}
      {word && (
        <PracticePanel
          id={panelId}
          language={language}
          listen={{
            pace: audio.pace,
            press: (pace) => audio.press(word, pace),
            state: audio.state,
          }}
          onReplay={canCompare ? () => void audio.play(word, "take") : undefined}
          word={word}
        />
      )}
    </div>
  );
}

/** What we heard in a miss said out loud and the words to practice, until the learner disputes it. */
export function LessonSpokenWords({
  result,
  step,
  take,
}: {
  result: LessonStepResult | null | undefined;
  step: PlayableLibraryStep;
  take?: Blob | null;
}) {
  return result?.heard && !result.isCorrect && !result.disputed && step.kind === "spokenAnswer" ? (
    <SpokenWords
      heard={result.heard}
      key={result.dispute?.takeId ?? step.id}
      step={step}
      take={take}
    />
  ) : null;
}
