"use client";

import { useSpeechPlayer } from "@zoonk/learn/speech/speech-player-provider";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useAudioPreload } from "./use-audio-preload";

/** `playing` says which of the two speeds is heard, so each button shows its own pause. */
export type PromptAudio = {
  isPlaying: boolean;
  playing: PromptSpeed | null;
  toggle: () => void;
  toggleSlow: () => void;
};

type PromptSpeed = "normal" | "slow";

const SLOW_RATE = 0.7;

const PlayerAudioContext = createContext<PromptAudio | null>(null);

/**
 * Plays the screen's prompt (a word, a letter, a listening sentence) once each time the screen
 * shows, through the app's one speech element, so a browser that blocked it leaves the play buttons
 * at rest until the learner taps one.
 */
export function PlayerAudioProvider({
  audioUrl,
  children,
}: {
  audioUrl: string | null;
  children: React.ReactNode;
}) {
  const player = useSpeechPlayer();
  const ownerRef = useRef({});
  const [playing, setPlaying] = useState<PromptSpeed | null>(null);
  const sourceFor = useAudioPreload([audioUrl]);

  const start = useCallback(
    (speed: PromptSpeed) => {
      if (!player || !audioUrl) {
        return;
      }

      void player
        .play({
          onStart: () => setPlaying(speed),
          owner: ownerRef.current,
          rate: speed === "slow" ? SLOW_RATE : 1,
          url: sourceFor(audioUrl),
        })
        .then(() => setPlaying((current) => (current === speed ? null : current)));
    },
    [audioUrl, player, sourceFor],
  );

  const press = useCallback(
    (speed: PromptSpeed) => {
      if (playing === speed) {
        player?.stop(ownerRef.current);
        return;
      }

      start(speed);
    },
    [playing, player, start],
  );

  useEffect(() => {
    const owner = ownerRef.current;
    start("normal");
    return () => player?.stop(owner);
  }, [player, start]);

  const value = useMemo(
    () =>
      audioUrl && player
        ? {
            isPlaying: playing !== null,
            playing,
            toggle: () => press("normal"),
            toggleSlow: () => press("slow"),
          }
        : null,
    [audioUrl, player, playing, press],
  );

  return <PlayerAudioContext value={value}>{children}</PlayerAudioContext>;
}

export function usePromptAudio(): PromptAudio | null {
  return useContext(PlayerAudioContext);
}
