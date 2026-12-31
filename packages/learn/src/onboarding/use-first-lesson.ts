"use client";

import { type LessonOneHeld } from "@zoonk/core/sessions/next-hold-contract";
import {
  type OnboardingFirstLesson,
  type OnboardingStep,
} from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { useEffect, useState } from "react";
import { type LessonLimit, toLessonLimit, useLiveLimit } from "../_components/help-limit-notice";
import { usePageVisit } from "../_utils/use-page-visit";
import { usePoll } from "../_utils/use-poll";
import { type GenerationFirstLesson, type GenerationRun } from "../generation/generation-run";
import { type OnboardingActions } from "./onboarding-actions";
import { getFirstLesson, getUnreadLesson, getWaitRun, isRunStopped } from "./steps/wait-run";

export type FirstLessonRead = {
  firstLesson: OnboardingFirstLesson | null;
  generationId: string | null;
  goalId: string;
  hold: LessonOneHeld | null;
};

/**
 * The goal says which lesson is lesson 1, and the run's stream when it's ready. A lesson the stream
 * names that the goal didn't is read again, and once the stream is over the goal is asked until
 * lesson 1 is ready. Reads that keep failing stop `run` as a lost connection, so its Reconnect reads
 * again without starting the run over. `limit` is what holds lesson 1, which no wait ends.
 */
export function useFirstLesson({
  generation,
  onRead,
  onRequired,
  read,
  readFirstLesson,
  rereads = false,
}: Pick<OnboardingActions, "readFirstLesson"> & {
  generation: GenerationRun | null;
  onRead: (read: FirstLessonRead) => void;
  /** A question the goal can't be planned without came up while waiting: it comes before lesson 1. */
  onRequired: (steps: OnboardingStep[]) => void;
  read: FirstLessonRead;
  /** `read` is from before a lesson the learner has just started, which may have been their last. */
  rereads?: boolean;
}): {
  firstLesson: GenerationFirstLesson | null;
  limit: LessonLimit | null;
  run: GenerationRun | null;
} {
  const { generationId, goalId } = read;
  const limit = useLiveLimit(read.hold && toLessonLimit(read.hold));

  const firstLesson = getFirstLesson({
    read: read.firstLesson,
    readGenerationId: generationId,
    run: generation,
  });

  const unread = getUnreadLesson({ read: read.firstLesson, run: generation });
  const [readFor, setReadFor] = useState<string | null>(null);
  const [stale, setStale] = useState(rereads);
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

  const waits = streamOver && !limit && (!firstLesson || firstLesson.status === "writing");

  const { here } = usePageVisit();

  const poll = usePoll({
    active: visible && (stale || (unread !== null && unread !== readFor) || waits),
    here,
    intervalMs: 3000,
    key: `${goalId}:${followed}:${unread}`,
    onPoll: async (signal) => {
      const { required, ...next } = await readFirstLesson(goalId);

      if (!signal.aborted) {
        setReadFor(unread);
        setStale(false);
        onRead({ ...next, generationId: followed, goalId });

        if (required.length > 0) {
          onRequired(required);
        }
      }
    },
  });

  return { firstLesson, limit, run: generation && getWaitRun({ poll, run: generation }) };
}
