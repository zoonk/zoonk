"use client";

import {
  type PronunciationAnswerGrade,
  type PronunciationReviewsView,
} from "@zoonk/core/language/pronunciation/pronunciation-contract";
import { Button } from "@zoonk/ui/components/button";
import { type Recording, useCanRecord, useVoiceRecorder } from "@zoonk/ui/hooks/use-voice-recorder";
import { cn } from "@zoonk/ui/lib/utils";
import { SnailIcon, Volume2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { type ReactNode, useEffect, useState } from "react";
import { ItemLine } from "../../questions/item-text";
import { HEARD_WORD_TONE, HeardWordLabel } from "../../speech/heard-word";
import { SoundsLike } from "../../speech/sounds-like";
import { SpeechFailedNote, SpeechStatusIcon, withoutFailure } from "../../speech/speech-parts";
import { SLOW_RATE } from "../../speech/speech-player-provider";
import { useSpokenAudio } from "../../speech/use-spoken-audio";

type ReviewSentence = PronunciationReviewsView["sentences"][number];

type Pace = "normal" | "slow";

/**
 * One sentence's sound for its screen: the buttons under the sentence and the bar's replay are the
 * same clip, so each shows what the other started and one failure is said once.
 */
export function useSentenceListen({
  language,
  recording,
  sentence,
}: {
  language: string;
  recording: boolean;
  sentence: ReviewSentence | null;
}) {
  const speech = useSpokenAudio(language);
  const [pace, setPace] = useState<Pace>("normal");
  const { cancel, speak } = speech;
  const sentenceId = sentence?.id;

  // A clip still loading when Record is pressed would otherwise play into the take.
  useEffect(() => {
    if (recording) {
      cancel();
    }
  }, [cancel, recording]);

  // The next sentence never opens under the last one's sound.
  useEffect(() => (sentenceId ? cancel : undefined), [cancel, sentenceId]);

  const play = (next: Pace) => {
    if (!sentence) {
      return;
    }

    setPace(next);

    speak({
      rate: next === "slow" ? SLOW_RATE : 1,
      segments: [
        { audioUrl: sentence.audioUrl, text: sentence.pieces.map((piece) => piece.text).join("") },
      ],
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

type SentenceListen = ReturnType<typeof useSentenceListen>;

function SentenceListenButtons({ language, listen }: { language: string; listen: SentenceListen }) {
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

/** The sentence again from the bar, beside Record, where the thumb already is. */
export function SentenceReplayButton({ listen }: { listen: SentenceListen }) {
  const t = useExtracted();
  const { pace, state } = listen;
  const isOn = pace === "normal" && state.status !== "idle";

  if (!listen.isAvailable) {
    return null;
  }

  return (
    <Button
      aria-busy={isOn && state.status === "loading"}
      aria-label={t("Hear the sentence again")}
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

/** The tint hugs the word, so its letters sit where plain text would and never pass the column. */
const FOCUS_MARK = "rounded-md box-decoration-clone font-bold";

function withStarts<TPiece extends { text: string }>(pieces: readonly TPiece[]) {
  return pieces.map((piece, index) => ({
    piece,
    start: pieces.slice(0, index).reduce((length, previous) => length + previous.text.length, 0),
  }));
}

function SentencePieces({
  grade,
  sentence,
}: {
  grade: PronunciationAnswerGrade | null;
  sentence: ReviewSentence;
}) {
  if (!grade) {
    return withStarts(sentence.pieces).map(({ piece, start }) =>
      piece.focus ? (
        <mark
          className={cn(
            FOCUS_MARK,
            "bg-primary/10 text-foreground underline decoration-2 underline-offset-4",
          )}
          key={start}
        >
          {piece.text}
        </mark>
      ) : (
        piece.text
      ),
    );
  }

  return withStarts(grade.pieces).map(({ piece, start }) =>
    piece.status ? (
      <mark
        className={cn(
          FOCUS_MARK,
          piece.status === "correct" ? "bg-success/10" : "bg-destructive/10",
          HEARD_WORD_TONE[piece.status],
        )}
        key={start}
      >
        <HeardWordLabel word={{ ...piece, status: piece.status }} />
      </mark>
    ) : (
      piece.text
    ),
  );
}

export function PronunciationSentence({
  cue,
  grade = null,
  language,
  listen,
  sentence,
}: {
  cue?: ReactNode;
  grade?: PronunciationAnswerGrade | null;
  language: string;
  listen: SentenceListen;
  sentence: ReviewSentence;
}) {
  const t = useExtracted();

  return (
    <section aria-label={t("The sentence to say")} className="flex flex-col items-start gap-3">
      <div className="flex flex-col gap-1">
        <p className="text-spoken" lang={language}>
          <SentencePieces grade={grade} sentence={sentence} />
        </p>

        {sentence.romanization && (
          <p className="text-muted-foreground text-sm">{sentence.romanization}</p>
        )}
      </div>

      {sentence.respelling && (
        <SoundsLike language={language} respelling={sentence.respelling} word={sentence.word} />
      )}

      <SentenceListenButtons language={language} listen={listen} />

      {sentence.tip && grade && !grade.isCorrect && (
        <p className="text-muted-foreground text-compact leading-snug">
          <ItemLine text={sentence.tip} />
        </p>
      )}

      {cue}
    </section>
  );
}

export function useWordRecorder(onRecorded: (recording: Recording) => void) {
  const canRecord = useCanRecord();
  const recorder = useVoiceRecorder({ onRecorded });

  return { available: canRecord && recorder.status !== "denied", recorder };
}
