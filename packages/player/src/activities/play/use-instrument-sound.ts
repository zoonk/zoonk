"use client";

import { type InstrumentId } from "@zoonk/core/library/instruments/play-contract";
import { useEffect, useMemo } from "react";
import { getVoice } from "../_utils/instrument-voice";
import { useActivityAudio } from "../_utils/use-activity-audio";
import { createInstrumentSound } from "./play-sound";

/** The instrument's sound, its samples on their way before the first press, and silent once the screen is left. */
export function useInstrumentSound(instrument: InstrumentId) {
  const startAudio = useActivityAudio();

  const sound = useMemo(
    () => createInstrumentSound({ instrument, startAudio }),
    [instrument, startAudio],
  );

  useEffect(() => {
    getVoice(instrument).catch(() => null);
    return () => sound.stop();
  }, [instrument, sound]);

  return sound;
}
