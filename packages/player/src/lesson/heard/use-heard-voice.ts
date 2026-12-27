"use client";

import { useSpeechPlayer } from "@zoonk/learn/speech/speech-player-provider";
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";

/** Where a clip that's already here is played from. The lesson loads all of them as it opens. */
export const HeardClipsContext = createContext<(url: string) => string>((url) => url);

/** The sound of a verdict comes first, and what it means after it. */
const AFTER_VERDICT_MS = 550;

export type HeardVoice = {
  /** A clip was asked for and couldn't be played, so its words are shown. */
  hasFailed: boolean;
  isPlaying: boolean;
  /** Nothing on this screen has been heard yet, as when a browser waits for a first touch. */
  isWaiting: boolean;
  say: (url: string | null) => void;
};

/**
 * Says a screen as it opens, and what a verdict means once there is one. `opening` is null while nothing may
 * speak, and `turn` says it again each time it changes.
 */
export function useHeardVoice({
  opening,
  turn = 0,
  verdict,
}: {
  opening: string | null;
  turn?: number;
  /** What to say after the check. Null before it, and on a screen that was answered before it opened. */
  verdict: string | null;
}): HeardVoice {
  const player = useSpeechPlayer();
  const sourceFor = use(HeardClipsContext);
  const owner = useRef({});
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasFailed, setHasFailed] = useState(false);
  const [isWaiting, setIsWaiting] = useState(opening !== null);

  const start = useCallback(
    ({ autoplay = false, url }: { autoplay?: boolean; url: string | null }) => {
      if (!url || !player) {
        return;
      }

      void player
        .play({
          autoplay,
          onStart: () => {
            setIsPlaying(true);
            setIsWaiting(false);
            setHasFailed(false);
          },
          owner: owner.current,
          rate: 1,
          url: sourceFor(url),
        })
        .then((end) => {
          if (end === "failed") {
            setHasFailed(true);
          }

          setIsPlaying(false);
        });
    },
    [player, sourceFor],
  );

  const open = useEffectEvent(() => start({ autoplay: true, url: opening }));

  useEffect(() => {
    const own = owner.current;
    open();
    return () => player?.stop(own);
  }, [opening, player, turn]);

  useEffect(() => {
    if (!verdict) {
      return;
    }

    const timer = setTimeout(() => start({ autoplay: true, url: verdict }), AFTER_VERDICT_MS);
    return () => clearTimeout(timer);
  }, [start, verdict]);

  return { hasFailed, isPlaying, isWaiting, say: (url) => start({ url }) };
}
