"use client";

import { useHoldPlayback } from "@zoonk/ui/hooks/use-hold-playback";
import { useCallback } from "react";
import { startActivityAudio } from "./activity-audio";

/** Starts the shared clock from a tap or key press, heard with an iPhone's silent switch on. */
export function useActivityAudio(): () => Promise<AudioContext> {
  const holdPlayback = useHoldPlayback();

  return useCallback(() => {
    holdPlayback();
    return startActivityAudio();
  }, [holdPlayback]);
}
