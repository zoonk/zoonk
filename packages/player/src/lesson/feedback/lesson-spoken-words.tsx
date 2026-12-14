"use client";

import { LessonRichText } from "@zoonk/learn/rich-text/lesson-rich-text";
import { HEARD_WORD_TONE, HeardWordLabel } from "@zoonk/learn/speech/heard-word";
import { SoundsLike } from "@zoonk/learn/speech/sounds-like";
import { type SpokenDispute } from "@zoonk/learn/speech/spoken-dispute";
import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { AudioLinesIcon, SnailIcon, Volume2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useId, useState } from "react";
import { type SpokenAnswerHeard } from "../lesson-player-types";
import { usePracticeWordAudio } from "./use-practice-word-audio";

type HeardWord = SpokenAnswerHeard["words"][number];
type PracticeWord = SpokenAnswerHeard["wordsToPractice"][number];

function PracticeWordButton({
  isSelected,
  onSelect,
  panelId,
  word,
}: {
  isSelected: boolean;
  onSelect: () => void;
  panelId: string;
  word: HeardWord;
}) {
  return (
    <button
      aria-controls={panelId}
      aria-pressed={isSelected}
      className={cn(
        "focus-visible:ring-ring/50 me-1.5 inline-block rounded-md px-1 outline-none focus-visible:ring-[3px]",
        "bg-destructive/10 hover:bg-destructive/15",
        isSelected &&
          "bg-destructive/20 hover:bg-destructive/20 contrast-more:ring-destructive contrast-more:ring-2",
        HEARD_WORD_TONE[word.status],
      )}
      onClick={onSelect}
      type="button"
    >
      <HeardWordLabel word={word} />
    </button>
  );
}

function PracticePanel({
  id,
  language,
  onPlay,
  onReplay,
  word,
}: {
  id: string;
  language: string;
  onPlay: (slow: boolean) => void;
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
        <SoundsLike language={language} respelling={word.respelling} word={word.text} />
        <span className="flex flex-wrap gap-1.5">
          {onReplay && (
            <Button onClick={onReplay} size="sm" variant="outline">
              <AudioLinesIcon aria-hidden="true" />
              {t("Your answer")}
            </Button>
          )}
          <Button onClick={() => onPlay(false)} size="sm" variant="outline">
            <Volume2Icon aria-hidden="true" />
            {t("Listen")}
          </Button>
          <Button onClick={() => onPlay(true)} size="sm" variant="outline">
            <SnailIcon aria-hidden="true" />
            {t("Slowly")}
          </Button>
        </span>
      </div>
      {word.tip && (
        <p className="text-sm leading-relaxed">
          <LessonRichText text={word.tip} />
        </p>
      )}
    </div>
  );
}

function findPracticeIndex(practice: readonly PracticeWord[], word: HeardWord): number {
  return word.status === "correct"
    ? -1
    : practice.findIndex((item) => item.text === word.text && item.status === word.status);
}

export function localTake(dispute: SpokenDispute | null | undefined, visible = true): Blob | null {
  return visible && (dispute?.status === "open" || dispute?.status === "failed")
    ? dispute.audio
    : null;
}

export function LessonSpokenWords({
  heard,
  language,
  take,
}: {
  take?: Blob | null;
  heard: SpokenAnswerHeard;
  language: string;
}) {
  const t = useExtracted();
  const panelId = useId();
  const practice = heard.wordsToPractice;
  const [selected, setSelected] = useState(0);
  const word = practice[selected];

  const audio = usePracticeWordAudio({ language, take });

  const select = (index: number) => {
    const next = practice[index];
    setSelected(index);

    if (next) {
      void audio.play(next, "compare");
    }
  };

  return (
    <div className="flex flex-col gap-2" data-slot="lesson-spoken-words">
      <p className="text-muted-foreground text-sm font-medium">{t("What we heard")}</p>
      <p className="text-lg leading-relaxed">
        {heard.words.length === 0 && heard.transcript}
        {heard.words.map((item, index) => {
          const key = `${item.text}-${index}`;
          const practiceIndex = findPracticeIndex(practice, item);

          return practiceIndex === -1 ? (
            <span className={cn("me-1.5 inline-block", HEARD_WORD_TONE[item.status])} key={key}>
              <HeardWordLabel word={item} />
            </span>
          ) : (
            <PracticeWordButton
              isSelected={practiceIndex === selected}
              key={key}
              onSelect={() => select(practiceIndex)}
              panelId={panelId}
              word={item}
            />
          );
        })}
      </p>
      {word && (
        <PracticePanel
          id={panelId}
          language={language}
          onPlay={(slow) => void audio.play(word, slow ? "slow" : "normal")}
          onReplay={audio.canCompare(word) ? () => void audio.play(word, "take") : undefined}
          word={word}
        />
      )}
    </div>
  );
}
