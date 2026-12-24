"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Voices load after the page on some phones. Longer than this, there's none. */
const VOICES_MS = 1500;

function pickVoice(language: string): SpeechSynthesisVoice | null {
  const base = language.split("-", 1)[0]?.toLowerCase() ?? "";

  // One that isn't on the phone sends the words to somebody's server, and these name a child.
  const voices = speechSynthesis
    .getVoices()
    .filter((voice) => voice.localService && voice.lang.toLowerCase().startsWith(base));

  return voices.find((voice) => voice.default) ?? voices[0] ?? null;
}

async function findVoice(language: string): Promise<SpeechSynthesisVoice | null> {
  if (!("speechSynthesis" in globalThis)) {
    return null;
  }

  const found = pickVoice(language);

  if (found || speechSynthesis.getVoices().length > 0) {
    return found;
  }

  await new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, VOICES_MS);

    speechSynthesis.addEventListener(
      "voiceschanged",
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });

  return pickVoice(language);
}

type Spoken = { language: string; lines: readonly string[] };

/**
 * Reads words aloud in the reader's language. The phone's own voice comes first: it's there at once, costs
 * nothing, says the child's name and sends it nowhere. `fetchRecording` is ours, for a language the phone
 * doesn't speak.
 */
export function useReadAloud(fetchRecording?: () => Promise<Blob | null>) {
  const [status, setStatus] = useState<"failed" | "idle" | "loading" | "playing">("idle");
  const audio = useRef<HTMLAudioElement | null>(null);
  const turn = useRef(0);

  const stop = useCallback(() => {
    turn.current += 1;
    audio.current?.pause();
    audio.current = null;

    if ("speechSynthesis" in globalThis) {
      speechSynthesis.cancel();
    }

    setStatus("idle");
  }, []);

  useEffect(() => stop, [stop]);

  const play = async ({ language, lines }: Spoken) => {
    stop();
    const mine = turn.current;
    const isMine = () => turn.current === mine;
    setStatus("loading");

    const voice = await findVoice(language);

    if (!isMine()) {
      return;
    }

    if (voice) {
      const said = lines.filter(Boolean).map((line) => {
        const utterance = new SpeechSynthesisUtterance(line);
        utterance.voice = voice;
        utterance.lang = voice.lang;
        return utterance;
      });

      said.at(-1)?.addEventListener("end", () => isMine() && setStatus("idle"));
      said.forEach((utterance) => speechSynthesis.speak(utterance));
      setStatus("playing");
      return;
    }

    const recording = await fetchRecording?.();

    if (!isMine()) {
      return;
    }

    if (!recording) {
      setStatus("failed");
      return;
    }

    const url = URL.createObjectURL(recording);
    const player = new Audio(url);
    audio.current = player;

    player.addEventListener("ended", () => {
      URL.revokeObjectURL(url);
      stop();
    });

    // oxlint-disable-next-line zoonk/no-silent-catch -- A browser that won't play it shows the button as failed.
    await player.play().then(
      () => isMine() && setStatus("playing"),
      () => isMine() && setStatus("failed"),
    );
  };

  return { play, status, stop };
}
