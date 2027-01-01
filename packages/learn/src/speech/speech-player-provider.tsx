"use client";

import { holdSounds } from "@zoonk/ui/lib/sounds";
import { createContext, use, useEffect, useMemo } from "react";
import { type HelpLimit } from "../_components/help-limit-notice";

/** A clip still `checking` may be replaced by a new voicing, so it's asked for again on replay. */
export type SpeechClipOutcome =
  | { checking?: boolean; status: "ready"; url: string }
  | { limit: HelpLimit | null; status: "failed" };

/**
 * Called only from the learner's tap, never on render or page load. `personal` words get a clip of
 * the learner's own.
 */
export type VoiceText = (input: {
  language: string;
  personal?: boolean;
  text: string;
}) => Promise<SpeechClipOutcome>;

type PlaybackEnd = "ended" | "failed" | "stopped";

type PlaybackOwner = object;

/** The pace of every "slowly" button. */
export const SLOW_RATE = 0.7;

/** Where a clip is, in the clip's own time: a slower `rate` stretches both alike. */
export type PlaybackTime = { elapsedMs: number; totalMs: number };

type SpeechPlayer = {
  canVoice: boolean;
  load: VoiceText;
  play: (input: {
    autoplay?: boolean;
    onStart?: () => void;
    onTime?: (time: PlaybackTime) => void;
    owner: PlaybackOwner;
    rate: number;
    url: string;
  }) => Promise<PlaybackEnd>;
  /** A tile tap can interrupt a reading even while the clip is loading. */
  prepare: (input: { owner: PlaybackOwner; cancel: () => void }) => void;
  /** Stops playback across all owners for a microphone, and whoever waits for quiet stays waiting. */
  silence: () => void;
  stop: (owner: PlaybackOwner) => void;
  /** Resolves once nothing plays or loads: at once when nothing does, never when it was silenced. */
  whenQuiet: () => Promise<void>;
};

const MS_PER_SECOND = 1000;

const SpeechPlayerContext = createContext<SpeechPlayer | null>(null);

function clipKey({ language, personal = false, text }: Parameters<VoiceText>[0]): string {
  return `${language}\n${String(personal)}\n${text}`;
}

type Playback = { finish: (end: PlaybackEnd) => void; owner: PlaybackOwner };
type Loading = Parameters<SpeechPlayer["prepare"]>[0];

function createSpeechPlayer(
  voice: VoiceText | null,
): SpeechPlayer & { dispose: () => void; unlock: () => void } {
  const clips = new Map<string, Promise<SpeechClipOutcome>>();
  let audio: HTMLAudioElement | null = null;
  let current: Playback | Loading | null = null;
  let waiting: (() => void)[] = [];

  const tellQuiet = () => {
    queueMicrotask(() => {
      if (!current) {
        const ready = waiting;
        waiting = [];
        ready.forEach((resolve) => resolve());
      }
    });
  };

  const whenQuiet = () =>
    current
      ? new Promise<void>((resolve) => {
          waiting.push(resolve);
        })
      : Promise.resolve();

  const getAudio = () => {
    audio ??= new Audio();
    return audio;
  };

  const load: VoiceText = (input) => {
    if (!voice) {
      return Promise.resolve({ limit: null, status: "failed" });
    }

    const key = clipKey(input);
    const cached = clips.get(key);

    if (cached) {
      return cached;
    }

    const loading = voice(input).then((outcome) => {
      if (outcome.status !== "ready" || outcome.checking) {
        clips.delete(key);
      }

      return outcome;
    });

    clips.set(key, loading);
    return loading;
  };

  const stopCurrent = (nextOwner?: PlaybackOwner) => {
    const previous = current;
    current = null;
    tellQuiet();

    if (previous && "cancel" in previous) {
      if (previous.owner !== nextOwner) {
        previous.cancel();
      }

      return;
    }

    audio?.pause();
    previous?.finish("stopped");
  };

  const prepare: SpeechPlayer["prepare"] = (input) => {
    stopCurrent(input.owner);
    current = input;
  };

  const play: SpeechPlayer["play"] = ({ autoplay, onStart, onTime, owner, rate, url }) => {
    stopCurrent(owner);
    const element = getAudio();

    return new Promise<PlaybackEnd>((resolve) => {
      const releaseSounds = holdSounds();

      const tell = () => {
        if (onTime && current === playback && Number.isFinite(element.duration)) {
          onTime({
            elapsedMs: element.currentTime * MS_PER_SECOND,
            totalMs: element.duration * MS_PER_SECOND,
          });
        }
      };

      const finish = (end: PlaybackEnd) => {
        element.removeEventListener("ended", onEnded);
        element.removeEventListener("error", onError);
        element.removeEventListener("timeupdate", tell);
        releaseSounds();

        if (current === playback) {
          current = null;
          tellQuiet();
        }

        resolve(end);
      };

      const onEnded = () => finish("ended");
      const onError = () => finish("failed");
      const playback: Playback = { finish, owner };

      current = playback;
      element.addEventListener("ended", onEnded);
      element.addEventListener("error", onError);
      element.addEventListener("timeupdate", tell);
      element.src = url;
      element.preservesPitch = true;
      // Loading a source resets the rate to the default one, so both are set.
      element.defaultPlaybackRate = rate;
      element.playbackRate = rate;

      element.play().then(
        () => {
          if (current === playback) {
            onStart?.();
            tell();
          }
        },
        (error: unknown) => {
          if (current === playback) {
            const blocked =
              autoplay && error instanceof DOMException && error.name === "NotAllowedError";

            finish(blocked ? "stopped" : "failed");
          }
        },
      );
    });
  };

  const stop = (owner: PlaybackOwner) => {
    if (current?.owner === owner) {
      stopCurrent(owner);
    }
  };

  // Mobile Safari lets an element play later only once it played or loaded during a gesture.
  // Loading makes no sound, so it doesn't interrupt the learner's music.
  const unlock = () => {
    const element = getAudio();

    if (element.paused) {
      element.load();
    }
  };

  const dispose = () => {
    stopCurrent();
    audio?.removeAttribute("src");
    audio?.load();
  };

  return {
    canVoice: voice !== null,
    dispose,
    load,
    play,
    prepare,
    silence: () => {
      waiting = [];
      stopCurrent();
    },
    stop,
    unlock,
    whenQuiet,
  };
}

/**
 * Mount it once, above every screen that speaks, with a `voice` that keeps its identity. The
 * learner's first tap or key press anywhere lets its one element play sound from then on, autoplay
 * included.
 */
export function SpeechPlayerProvider({
  children,
  voice,
}: {
  children: React.ReactNode;
  voice: VoiceText | null;
}) {
  const player = useMemo(() => createSpeechPlayer(voice), [voice]);

  useEffect(() => () => player.dispose(), [player]);

  useEffect(() => {
    const controller = new AbortController();

    const onGesture = () => {
      // Escape doesn't activate the page, so it can't unlock the element; a later gesture will.
      // Firefox before 120 has no `userActivation`, and never needed the unlock.
      if ("userActivation" in navigator && !navigator.userActivation.isActive) {
        return;
      }

      player.unlock();
      controller.abort();
    };

    const options = { capture: true, signal: controller.signal };
    document.addEventListener("pointerup", onGesture, options);
    document.addEventListener("keydown", onGesture, options);

    return () => controller.abort();
  }, [player]);

  return <SpeechPlayerContext value={player}>{children}</SpeechPlayerContext>;
}

export function useSpeechPlayer(): SpeechPlayer | null {
  return use(SpeechPlayerContext);
}
