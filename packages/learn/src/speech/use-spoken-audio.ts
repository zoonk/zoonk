"use client";

import { isTTSSupportedLanguage } from "@zoonk/utils/languages";
import { useCallback, useEffect, useRef, useState } from "react";
import { type HelpLimit } from "../_components/help-limit-notice";
import {
  type PlaybackTime,
  type SpeechClipOutcome,
  useSpeechPlayer,
} from "./speech-player-provider";

type SpokenText =
  | string
  | { audioUrl: string; text: null }
  | {
      audioUrl: string | null;
      personal?: boolean;
      /** How the line reads, when it's shown: one spelling can be said more than one way. */
      romanization?: string | null;
      text: string;
    };

export type SpokenAudioState =
  | { status: "idle" | "loading" | "playing" }
  | { limit: HelpLimit | null; status: "failed" };

type SpeakInput = {
  onDone?: () => void;
  /** Where the clip being played is, a few times a second. */
  onTime?: (time: PlaybackTime) => void;
  rate?: number;
  segments: readonly SpokenText[];
};

type SpeechPlayer = NonNullable<ReturnType<typeof useSpeechPlayer>>;

type Reading = Required<Pick<SpeakInput, "rate">> &
  Pick<SpeakInput, "onDone" | "onTime"> & {
    cancel: () => void;
    isCurrent: () => boolean;
    language: string;
    owner: object;
    player: SpeechPlayer;
    segments: readonly SpokenText[];
    setState: (state: SpokenAudioState) => void;
  };

const IDLE: SpokenAudioState = { status: "idle" };
const LOADING: SpokenAudioState = { status: "loading" };
const PLAYING: SpokenAudioState = { status: "playing" };

function loadSegment({
  language,
  player,
  segment,
}: {
  language: string;
  player: SpeechPlayer;
  segment: SpokenText;
}): Promise<SpeechClipOutcome> {
  if (typeof segment === "string") {
    return player.load({ language, text: segment });
  }

  if (segment.text === null) {
    return Promise.resolve({ status: "ready", url: segment.audioUrl });
  }

  return segment.audioUrl
    ? Promise.resolve({ status: "ready", url: segment.audioUrl })
    : player.load({
        language,
        text: segment.text,
        ...(segment.personal && { personal: true }),
        ...(segment.romanization && { romanization: segment.romanization }),
      });
}

function withoutRecording(segments: readonly SpokenText[], index: number): SpokenText[] {
  return segments.map((segment, position) =>
    position === index && typeof segment !== "string" && segment.text !== null
      ? { ...segment, audioUrl: null }
      : segment,
  );
}

async function readFrom(reading: Reading, index: number): Promise<void> {
  const segment = reading.segments[index];

  if (segment === undefined) {
    reading.player.stop(reading.owner);
    reading.setState(IDLE);
    reading.onDone?.();
    return;
  }

  reading.player.prepare({ cancel: reading.cancel, owner: reading.owner });
  const clip = await loadSegment({ ...reading, segment });

  if (!reading.isCurrent()) {
    return;
  }

  if (clip.status === "failed") {
    reading.player.stop(reading.owner);
    reading.setState(clip);
    return;
  }

  const next = reading.segments[index + 1];

  if (next !== undefined) {
    void loadSegment({ ...reading, segment: next });
  }

  const end = await reading.player.play({
    onStart: () => {
      if (reading.isCurrent()) {
        reading.setState(PLAYING);
      }
    },
    onTime: (time) => {
      if (reading.isCurrent()) {
        reading.onTime?.(time);
      }
    },
    owner: reading.owner,
    rate: reading.rate,
    url: clip.url,
  });

  if (!reading.isCurrent()) {
    return;
  }

  if (end === "ended") {
    await readFrom(reading, index + 1);
    return;
  }

  if (
    end === "failed" &&
    typeof segment !== "string" &&
    segment.audioUrl &&
    segment.text !== null
  ) {
    await readFrom({ ...reading, segments: withoutRecording(reading.segments, index) }, index);
    return;
  }

  reading.setState(end === "failed" ? { limit: null, status: "failed" } : IDLE);
}

/** The clip is asked for on the learner's tap (`speak`), never on render. */
export function useSpokenAudio(language: string) {
  const player = useSpeechPlayer();
  const [state, setState] = useState<SpokenAudioState>(IDLE);
  const runRef = useRef(0);
  const ownerRef = useRef<object>({});

  const cancel = useCallback(() => {
    runRef.current += 1;
    player?.stop(ownerRef.current);
    setState(IDLE);
  }, [player]);

  const speak = useCallback(
    ({ onDone, onTime, rate = 1, segments }: SpeakInput) => {
      if (!player) {
        return;
      }

      runRef.current += 1;
      const run = runRef.current;
      setState(LOADING);

      void readFrom(
        {
          cancel,
          isCurrent: () => runRef.current === run,
          language,
          onDone,
          onTime,
          owner: ownerRef.current,
          player,
          rate,
          segments,
          setState,
        },
        0,
      );
    },
    [cancel, language, player],
  );

  useEffect(
    () => () => {
      runRef.current += 1;
      player?.stop(ownerRef.current);
      setState(IDLE);
    },
    [player],
  );

  return {
    cancel,
    isAvailable: Boolean(player?.canVoice) && isTTSSupportedLanguage(language),
    speak,
    state,
  };
}
