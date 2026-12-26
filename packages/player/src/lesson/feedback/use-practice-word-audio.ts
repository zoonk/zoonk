"use client";

import { type SpokenTakeClip } from "@zoonk/core/library/language/spoken-answer-contract";
import { SLOW_RATE, useSpeechPlayer } from "@zoonk/learn/speech/speech-player-provider";
import { useSpokenAudio } from "@zoonk/learn/speech/use-spoken-audio";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { useEffect, useRef, useState } from "react";
import { useActivityAudio } from "../../activities/_utils/use-activity-audio";

type PracticeSound = {
  audioUrl: string | null;
  text: string;
  respelling: string | null;
  takeClip?: SpokenTakeClip;
};

async function playClip({
  clip,
  signal,
  startAudio,
  take,
}: {
  clip: SpokenTakeClip;
  signal: AbortSignal;
  startAudio: () => Promise<AudioContext>;
  take: Blob;
}) {
  const context = await startAudio();
  const buffer = await context.decodeAudioData(await take.arrayBuffer());

  if (signal.aborted) {
    return;
  }

  const { startMs, endMs } = clip;

  if (startMs < 0 || endMs <= startMs || endMs > buffer.duration * MS_PER_SECOND) {
    throw new RangeError("Word outside recording");
  }

  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);

  await new Promise<void>((resolve) => {
    const stop = () => source.stop();

    source.addEventListener(
      "ended",
      () => {
        signal.removeEventListener("abort", stop);
        source.disconnect();
        resolve();
      },
      { once: true },
    );

    signal.addEventListener("abort", stop, { once: true });
    source.start(0, startMs / MS_PER_SECOND, (endMs - startMs) / MS_PER_SECOND);
  });
}

export function usePracticeWordAudio({ language, take }: { language: string; take?: Blob | null }) {
  const player = useSpeechPlayer();
  const startAudio = useActivityAudio();
  const { cancel, speak } = useSpokenAudio(language);
  const pending = useRef<AbortController | null>(null);
  const [failed, setFailed] = useState<SpokenTakeClip | null>(null);

  useEffect(() => {
    if (!take) {
      return;
    }

    return () => {
      pending.current?.abort();
      cancel();
    };
  }, [cancel, take]);

  const canCompare = (word: PracticeSound) =>
    Boolean(
      take && word.takeClip && failed !== word.takeClip && typeof AudioContext === "function",
    );

  const play = async (word: PracticeSound, mode: "compare" | "take" | "normal" | "slow") => {
    pending.current?.abort();
    cancel();
    const controller = new AbortController();
    pending.current = controller;
    const { signal } = controller;

    if ((mode === "compare" || mode === "take") && take && word.takeClip && canCompare(word)) {
      player?.silence();

      try {
        await playClip({ clip: word.takeClip, signal, startAudio, take });
      } catch {
        if (!signal.aborted) {
          setFailed(word.takeClip);
        }
      }
    }

    if (signal.aborted || mode === "take") {
      return;
    }

    const segment = word.respelling
      ? word.audioUrl && { audioUrl: word.audioUrl, text: null }
      : word;

    if (!segment) {
      return;
    }

    const slowly = () => speak({ rate: SLOW_RATE, segments: [segment] });

    if (mode === "slow") {
      slowly();
    } else {
      speak({ onDone: mode === "compare" ? slowly : undefined, segments: [segment] });
    }
  };

  return { canCompare, play };
}
