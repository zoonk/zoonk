"use client";

import { useAudioPreload } from "../../use-audio-preload";
import { useLessonPlayer } from "../lesson-player-context";
import { heardParts } from "./heard-parts";
import { isHeardStep, listHeardClips } from "./heard-step";
import { HeardClipsContext } from "./use-heard-voice";

/**
 * Brings every clip of a lesson that's heard as it opens, so losing the signal halfway never makes it silent. Its
 * first screen waits for the code of its parts, so it never comes up empty.
 */
export function HeardClipsProvider({ children }: { children: React.ReactNode }) {
  const { state } = useLessonPlayer();
  const steps = Object.values(state.steps);
  heardParts.useModule({ enabled: steps.some((step) => isHeardStep(step)), wait: true });
  const sourceFor = useAudioPreload(listHeardClips(steps));
  return <HeardClipsContext value={sourceFor}>{children}</HeardClipsContext>;
}
