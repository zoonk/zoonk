"use client";

import { wait } from "@zoonk/utils/wait";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { usePlayerInteractionState } from "../../player-context";
import { SOUND_WAIT_MS } from "./activity-audio";
import { type InstrumentName, type Voice, getVoice } from "./instrument-voice";
import { type SoundEvent } from "./sound-events";
import { useActivityAudio } from "./use-activity-audio";

const DEFAULT_DURATION = 1.2;
const SCHEDULE_AHEAD = 0.03;

export type InstrumentStatus = "loading" | "ready" | "unavailable";

export function useInstrument(name: InstrumentName) {
  const interaction = usePlayerInteractionState();
  const [status, setStatus] = useState<InstrumentStatus>("loading");
  const plays = useRef(0);
  const playing = useRef<Voice | null>(null);
  const startAudio = useActivityAudio();
  const stopId = useId();

  useEffect(() => {
    if (interaction === "paused") {
      return;
    }

    const controller = new AbortController();

    getVoice(name).then(
      () => !controller.signal.aborted && setStatus("ready"),
      () => !controller.signal.aborted && setStatus("unavailable"),
    );

    return () => controller.abort();
  }, [interaction, name]);

  // The voice is shared by every screen, so this stops only the notes this one started, queued ones
  // included, and drops a play still starting. It also runs when the screen is hidden or gone.
  const stop = useCallback(() => {
    plays.current += 1;
    playing.current?.stop({ stopId });
    playing.current = null;
  }, [stopId]);

  useEffect(() => stop, [stop]);

  const play = useCallback(
    async (events: readonly SoundEvent[], duration = DEFAULT_DURATION) => {
      const played = plays.current;

      const [context, voice] = await Promise.race([
        Promise.all([startAudio(), getVoice(name)]),
        wait(SOUND_WAIT_MS).then(() => [null, null] as const),
      ]).catch(() => [null, null] as const);

      if (played !== plays.current) {
        return;
      }

      if (!context || !voice) {
        setStatus("unavailable");
        return;
      }

      setStatus("ready");

      const start = context.currentTime + SCHEDULE_AHEAD;

      playing.current = voice;

      for (const event of events) {
        voice.start({
          duration: event.duration ?? duration,
          note: event.midi,
          stopId,
          time: start + event.at,
        });
      }
    },
    [name, startAudio, stopId],
  );

  return { play, status, stop };
}
