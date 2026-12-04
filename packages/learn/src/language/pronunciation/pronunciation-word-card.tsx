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
import { SpeechFailedNote, SpeechStatusIcon, withoutFailure } from "../../speech/speech-parts";
import { useSpokenAudio } from "../../speech/use-spoken-audio";

type ReviewSentence = PronunciationReviewsView["sentences"][number];

type Pace = "normal" | "slow";

const SLOW_RATE = 0.7;

function SentenceListenButtons({
  disabled,
  language,
  sentence,
}: {
  disabled: boolean;
  language: string;
  sentence: ReviewSentence;
}) {
  const t = useExtracted();
  const speech = useSpokenAudio(language);
  const [pace, setPace] = useState<Pace>("normal");
  const buttonState = withoutFailure(speech.state);
  const { status } = buttonState;
  const isBusy = status === "loading" || status === "playing";
  const { cancel } = speech;

  // A clip still loading when Record is pressed would otherwise play into the take.
  useEffect(() => {
    if (disabled) {
      cancel();
    }
  }, [cancel, disabled]);

  const play = (next: Pace) => {
    setPace(next);

    speech.speak({
      rate: next === "slow" ? SLOW_RATE : 1,
      segments: [
        { audioUrl: sentence.audioUrl, text: sentence.pieces.map((piece) => piece.text).join("") },
      ],
    });
  };

  const iconFor = (button: Pace, idle: ReactNode) =>
    button === pace ? <SpeechStatusIcon idle={idle} state={buttonState} /> : idle;

  if (!speech.isAvailable) {
    return null;
  }

  return (
    <div className="flex flex-col items-start gap-3">
      <div className="flex flex-wrap gap-2">
        <Button
          aria-busy={pace === "normal" && status === "loading"}
          disabled={disabled}
          onClick={() => (isBusy && pace === "normal" ? speech.cancel() : play("normal"))}
          size="sm"
          type="button"
          variant="outline"
        >
          {iconFor("normal", <Volume2Icon aria-hidden="true" />)}
          {t("Listen")}
        </Button>
        <Button
          aria-busy={pace === "slow" && status === "loading"}
          disabled={disabled}
          onClick={() => (isBusy && pace === "slow" ? speech.cancel() : play("slow"))}
          size="sm"
          type="button"
          variant="outline"
        >
          {iconFor("slow", <SnailIcon aria-hidden="true" />)}
          {t("Listen slowly")}
        </Button>
      </div>

      {speech.state.status === "failed" && (
        <SpeechFailedNote
          language={language}
          limit={speech.state.limit}
          onRetry={() => play(pace)}
        />
      )}
    </div>
  );
}

const FOCUS_MARK = "rounded-md px-0.5 font-bold";

/** Where each piece starts in the sentence: a key that stays put, since pieces never reorder. */
function withStarts<TPiece extends { text: string }>(pieces: readonly TPiece[]) {
  return pieces.map((piece, index) => ({
    piece,
    start: pieces
      .slice(0, index)
      .reduce((length, previous) => length + previous.text.length, 0),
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
  recording = false,
  sentence,
}: {
  cue?: ReactNode;
  grade?: PronunciationAnswerGrade | null;
  language: string;
  recording?: boolean;
  sentence: ReviewSentence;
}) {
  const t = useExtracted();

  return (
    <section aria-label={t("The sentence to say")} className="flex flex-col items-start gap-3">
      <div className="flex flex-col gap-1">
        <p className="text-2xl leading-tight font-semibold tracking-[-0.02em]" lang={language}>
          <SentencePieces grade={grade} sentence={sentence} />
        </p>

        {sentence.romanization && (
          <p className="text-muted-foreground text-sm">{sentence.romanization}</p>
        )}
      </div>

      {sentence.respelling && (
        <p className="flex items-baseline gap-2">
          <span className="font-semibold" lang={language}>
            {sentence.word}
          </span>
          <span className="text-muted-foreground text-sm">
            {t("sounds like {respelling}", { respelling: sentence.respelling })}
          </span>
        </p>
      )}

      <SentenceListenButtons disabled={recording} language={language} sentence={sentence} />

      {sentence.tip && (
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
