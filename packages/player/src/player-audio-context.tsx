"use client";

import { SLOW_RATE, useSpeechPlayer } from "@zoonk/learn/speech/speech-player-provider";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { useAudioPreload } from "./use-audio-preload";

/** `playing` says which of the two speeds is heard, so each button shows its own pause. */
export type PromptAudio = {
  failed: boolean;
  playing: PromptSpeed | null;
  toggle: () => void;
  toggleSlow: () => void;
};

type PromptSpeed = "normal" | "slow";

const PlayerAudioContext = createContext<PromptAudio | null>(null);

/**
 * Plays the screen's prompt (a word, a letter, a listening sentence) once each time the screen
 * shows, through the app's one speech element, so a browser that blocked it leaves the play buttons
 * at rest until the learner taps one. A prompt that doesn't autoplay waits for that tap.
 */
export function PlayerAudioProvider({
  audioUrl,
  autoplays = true,
  children,
}: {
  audioUrl: string | null;
  autoplays?: boolean;
  children: React.ReactNode;
}) {
  const player = useSpeechPlayer();
  const ownerRef = useRef({});
  const [failure, setFailure] = useState<string | null>(null);
  const failed = audioUrl !== null && failure === audioUrl;
  const [playing, setPlaying] = useState<PromptSpeed | null>(null);
  const sourceFor = useAudioPreload([audioUrl]);

  const start = useCallback(
    ({
      speed,
      autoplay = false,
      retry = false,
    }: {
      speed: PromptSpeed;
      autoplay?: boolean;
      retry?: boolean;
    }) => {
      if (!player || !audioUrl) {
        return;
      }

      void player
        .play({
          autoplay,
          onStart: () => {
            setPlaying(speed);
            setFailure(null);
          },
          owner: ownerRef.current,
          rate: speed === "slow" ? SLOW_RATE : 1,
          url: retry ? audioUrl : sourceFor(audioUrl),
        })
        .then((end) => {
          if (end === "failed") {
            setFailure(audioUrl);
          }

          setPlaying((current) => (current === speed ? null : current));
        });
    },
    [audioUrl, player, sourceFor],
  );

  const press = (speed: PromptSpeed) => {
    if (playing === speed) {
      player?.stop(ownerRef.current);
      return;
    }

    start({ retry: failed, speed });
  };

  useEffect(() => {
    const owner = ownerRef.current;

    if (autoplays) {
      start({ autoplay: true, speed: "normal" });
    }

    return () => player?.stop(owner);
  }, [autoplays, player, start]);

  const value =
    audioUrl && player
      ? { failed, playing, toggle: () => press("normal"), toggleSlow: () => press("slow") }
      : null;

  return <PlayerAudioContext value={value}>{children}</PlayerAudioContext>;
}

export function usePromptAudio(): PromptAudio | null {
  return useContext(PlayerAudioContext);
}
