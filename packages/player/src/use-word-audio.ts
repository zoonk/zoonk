"use client";

import { useSpeechPlayer } from "@zoonk/learn/speech/speech-player-provider";
import { useEffect, useRef } from "react";
import { CANT_LISTEN_TODAY, useTodayChoice } from "./lesson/use-today-choice";
import { useAudioPreload } from "./use-audio-preload";

/** Picking a tile can play a word without asking, unlike a tap on a playback button. */
export function useOptionAudio(options: readonly { audioUrl: string | null }[]) {
  const [silent] = useTodayChoice(CANT_LISTEN_TODAY);
  const player = useSpeechPlayer();
  const ownerRef = useRef({});
  const sourceFor = useAudioPreload(silent ? [] : options.map(({ audioUrl }) => audioUrl));

  useEffect(() => {
    if (silent || !player) {
      return;
    }

    const owner = ownerRef.current;
    return () => player.stop(owner);
  }, [player, silent]);

  if (silent || !player) {
    return null;
  }

  return (url: string | null) => {
    if (url) {
      void player.play({ owner: ownerRef.current, rate: 1, url: sourceFor(url) });
    }
  };
}
