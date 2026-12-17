"use client";

import { type OnboardingFirstLesson } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { useEffect, useState } from "react";
import { usePoll } from "../_utils/use-poll";
import { type GenerationFirstLesson, type GenerationRun } from "../generation/generation-run";
import { type OnboardingActions } from "./onboarding-actions";
import { getFirstLesson, getUnreadLesson, getWaitRun, isRunStopped } from "./steps/wait-run";

export type FirstLessonRead = {
  firstLesson: OnboardingFirstLesson | null;
  generationId: string | null;
  goalId: string;
};

/**
 * The goal says which lesson is lesson 1, and the run's stream when it's ready. A lesson the stream
 * names that the goal didn't is read again, and once the stream is over the goal is asked until
 * lesson 1 is ready. Reads that keep failing stop `run` as a lost connection, so its Reconnect reads
 * again without starting the run over.
 */
export function useFirstLesson({
  generation,
  onRead,
  read,
  readFirstLesson,
}: Pick<OnboardingActions, "readFirstLesson"> & {
  generation: GenerationRun | null;
  onRead: (read: FirstLessonRead) => void;
  read: FirstLessonRead;
}): { firstLesson: GenerationFirstLesson | null; run: GenerationRun | null } {
  const { generationId, goalId } = read;

  const firstLesson = getFirstLesson({
    read: read.firstLesson,
    readGenerationId: generationId,
    run: generation,
  });

  const unread = getUnreadLesson({ read: read.firstLesson, run: generation });
  const [readFor, setReadFor] = useState<string | null>(null);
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

  const waits = streamOver && (!firstLesson || firstLesson.status === "writing");

  const poll = usePoll({
    active: visible && ((unread !== null && unread !== readFor) || waits),
    intervalMs: 3000,
    key: `${goalId}:${followed}:${unread}`,
    onPoll: async (signal) => {
      const next = await readFirstLesson(goalId);

      if (!signal.aborted) {
        setReadFor(unread);
        onRead({ firstLesson: next, generationId: followed, goalId });
      }
    },
  });

  return { firstLesson, run: generation && getWaitRun({ poll, run: generation }) };
}
