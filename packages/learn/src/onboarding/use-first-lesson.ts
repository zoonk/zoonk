"use client";

import { type OnboardingFirstLesson } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { useEffect, useState } from "react";
import { usePoll } from "../_utils/use-poll";
import { type GenerationFirstLesson, type GenerationRun } from "../generation/generation-run";
import { type OnboardingActions } from "./onboarding-actions";
import { getFirstLesson, isRunStopped } from "./steps/wait-run";

/** The goal's first lesson as it was read, and the run it was read beside. */
export type FirstLessonRead = {
  firstLesson: OnboardingFirstLesson | null;
  generationId: string | null;
  goalId: string;
};

/** The run's stream says when lesson 1 is ready; once it's over, the goal is asked until it is. */
export function useFirstLesson({
  generation,
  onRead,
  read,
  readFirstLesson,
}: Pick<OnboardingActions, "readFirstLesson"> & {
  generation: GenerationRun | null;
  onRead: (read: FirstLessonRead) => void;
  read: FirstLessonRead;
}): GenerationFirstLesson | null {
  const { generationId, goalId } = read;

  const firstLesson = getFirstLesson({
    read: read.firstLesson,
    readGenerationId: generationId,
    run: generation,
  });

  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const changed = () => setVisible(document.visibilityState === "visible");
    changed();
    document.addEventListener("visibilitychange", changed);
    return () => document.removeEventListener("visibilitychange", changed);
  }, []);

  const followed = generation?.id ?? generationId;

  const streamOver =
    generation?.ended || generation?.status === "ready" || isRunStopped(generation);

  usePoll({
    active: visible && streamOver && (!firstLesson || firstLesson.status === "writing"),
    intervalMs: 3000,
    key: `${goalId}:${followed}`,
    onPoll: async (signal) => {
      const next = await readFirstLesson(goalId);

      if (!signal.aborted) {
        onRead({ firstLesson: next, generationId: followed, goalId });
      }
    },
  });

  return firstLesson;
}
