"use client";

import { usePoll } from "@zoonk/learn/_utils/use-poll";
import { readGoalRebuild } from "@zoonk/learner-web/lib/goals/read-goal-rebuild";

const REBUILD_POLL_MS = 10_000;

/**
 * A new country's or audience's plan is prepared in the background. The goal's run ID can still be
 * the previous run's until the rebuild starts, so a page follows the rebuild itself and reads itself
 * again (`onSettled`) once it's saved or failed.
 */
export function RebuildFollower({ goalId, onSettled }: { goalId: string; onSettled: () => void }) {
  usePoll({
    active: true,
    intervalMs: REBUILD_POLL_MS,
    // A read that keeps failing (the goal gone, the API down) stops after usePoll's few errors.
    onPoll: async (signal) => {
      const rebuild = await readGoalRebuild(goalId);

      if (rebuild !== "preparing" && !signal.aborted) {
        onSettled();
      }
    },
    startNow: false,
    timeoutMs: Number.POSITIVE_INFINITY,
  });

  return null;
}
