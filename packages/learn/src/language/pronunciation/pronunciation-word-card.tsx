"use client";

import { type PronunciationReviewsView } from "@zoonk/core/language/pronunciation/pronunciation-contract";
import { Button } from "@zoonk/ui/components/button";
import { useCanRecord, useVoiceRecorder } from "@zoonk/ui/hooks/use-voice-recorder";
import { SnailIcon, Volume2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ReactNode, useEffect, useState } from "react";
import { ItemLine } from "../../questions/item-text";
import { SpeechFailedNote, SpeechStatusIcon, withoutFailure } from "../../speech/speech-parts";
import { SLOW_RATE } from "../../speech/speech-player-provider";
import { useSpokenAudio } from "../../speech/use-spoken-audio";

type ReviewWord = PronunciationReviewsView["words"][number];

type Pace = "normal" | "slow";

/**
 * One word's sound for its screen: the buttons under the word and the bar's replay are the same
 * clip, so each shows what the other started and one failure is said once.
 */
export function useWordListen({
  language,
  recording,
  word,
}: {
  language: string;
  recording: boolean;
  word: ReviewWord | null;
}) {
  const speech = useSpokenAudio(language);
  const [pace, setPace] = useState<Pace>("normal");
  const { cancel, speak } = speech;
  const wordId = word?.id;

  // A clip still loading when Record is pressed would otherwise play into the take.
  useEffect(() => {
    if (recording) {
      cancel();
    }
  }, [cancel, recording]);

  // The next word never opens under the last one's sound.
  useEffect(() => (wordId ? cancel : undefined), [cancel, wordId]);

  const play = (next: Pace) => {
    if (!word) {
      return;
    }

    setPace(next);

    speak({
      rate: next === "slow" ? SLOW_RATE : 1,
      segments: [{ audioUrl: word.audioUrl, text: word.word }],
    });
  };

  const state = withoutFailure(speech.state);
  const isBusy = state.status === "loading" || state.status === "playing";

  return {
    disabled: recording,
    failed: speech.state.status === "failed" ? speech.state : null,
    isAvailable: speech.isAvailable,
    pace,
    press: (next: Pace) => (isBusy && pace === next ? cancel() : play(next)),
    retry: () => play(pace),
    state,
  };
}

type WordListen = ReturnType<typeof useWordListen>;

function WordListenButtons({ language, listen }: { language: string; listen: WordListen }) {
  const t = useExtracted();
  const { disabled, failed, pace, press, state } = listen;

  const iconFor = (button: Pace, idle: ReactNode) =>
    button === pace ? <SpeechStatusIcon idle={idle} state={state} /> : idle;

  if (!listen.isAvailable) {
    return null;
  }

  return (
    <div className="flex flex-col items-start gap-3">
      <div className="flex flex-wrap gap-2">
        <Button
          aria-busy={pace === "normal" && state.status === "loading"}
          disabled={disabled}
          onClick={() => press("normal")}
          size="sm"
          type="button"
          variant="outline"
        >
          {iconFor("normal", <Volume2Icon aria-hidden="true" />)}
          {t("Listen")}
        </Button>
        <Button
          aria-busy={pace === "slow" && state.status === "loading"}
          disabled={disabled}
          onClick={() => press("slow")}
          size="sm"
          type="button"
          variant="outline"
        >
          {iconFor("slow", <SnailIcon aria-hidden="true" />)}
          {t("Listen slowly")}
        </Button>
      </div>

      {failed && (
        <SpeechFailedNote language={language} limit={failed.limit} onRetry={listen.retry} />
      )}
    </div>
  );
}

/** The word again from the bar, beside Record, where the thumb already is. */
export function WordReplayButton({ listen }: { listen: WordListen }) {
  const t = useExtracted();
  const { pace, state } = listen;
  const isOn = pace === "normal" && state.status !== "idle";

  if (!listen.isAvailable) {
    return null;
  }

  return (
    <Button
      aria-busy={isOn && state.status === "loading"}
      aria-label={t("Hear the word again")}
      className="size-11 shrink-0"
      disabled={listen.disabled}
      onClick={() => listen.press("normal")}
      size="icon"
      type="button"
      variant="outline"
    >
      {isOn ? (
        <SpeechStatusIcon idle={<Volume2Icon aria-hidden="true" />} state={state} />
      ) : (
        <Volume2Icon aria-hidden="true" />
      )}
    </Button>
  );
}

export function PronunciationWord({
  cue,
  language,
  listen,
  word,
}: {
  cue?: ReactNode;
  language: string;
  listen: WordListen;
  word: ReviewWord;
}) {
  const t = useExtracted();

  return (
    <section aria-label={t("The word to say")} className="flex flex-col items-start gap-3">
      <div className="flex flex-col gap-1">
        <p className="text-title" lang={language}>
          {word.word}
        </p>

        {word.romanization && <p className="text-muted-foreground">{word.romanization}</p>}

        {word.respelling && (
          <p className="text-muted-foreground text-sm">
            {t("Say it like")}{" "}
            <span className="text-foreground font-mono font-medium">{word.respelling}</span>
          </p>
        )}
      </div>

      <WordListenButtons language={language} listen={listen} />

      {word.tip && (
        <p className="text-muted-foreground text-compact leading-snug">
          <ItemLine text={word.tip} />
        </p>
      )}

      {cue}
    </section>
  );
}

export function useWordRecorder(
  onRecorded: (recording: { audio: Blob; durationMs: number }) => void,
) {
  const canRecord = useCanRecord();
  const recorder = useVoiceRecorder({ onRecorded });

  return { available: canRecord && recorder.status !== "denied", recorder };
}
