"use client";

import { useAudioPreload } from "../../use-audio-preload";
import { useLessonPlayer } from "../lesson-player-context";
import { listHeardClips } from "./heard-step";
import { HeardClipsContext } from "./use-heard-voice";

/** Brings every clip of a lesson that's heard as it opens, so losing the signal halfway never makes it silent. */
export function HeardClipsProvider({ children }: { children: React.ReactNode }) {
  const { state } = useLessonPlayer();
  const sourceFor = useAudioPreload(listHeardClips(Object.values(state.steps)));
  return <HeardClipsContext value={sourceFor}>{children}</HeardClipsContext>;
}
