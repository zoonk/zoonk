"use client";

import { type Dispatch, type SetStateAction } from "react";
import { usePoll } from "../../_utils/use-poll";
import { type PlacementOutcome } from "../onboarding-actions";

type Ready = Extract<PlacementOutcome, { status: "ready" }>;
type Progress = Exclude<PlacementOutcome, Ready | { status: "failed" }>;

/** A wait for a test's questions: the reply that has them is kept on the wait it answered. */
export type PlacementQuestionWait = { arrived?: Ready; kind: "waiting" };

/**
 * Checks on a wait for a test's questions. A reply lands only on the wait it was asked for, so one
 * that comes back after the learner left, or for an earlier test, never opens on another screen.
 */
export function usePlacementQuestionPoll<Phase>({
  onProgress,
  paused = false,
  read,
  setPhase,
  waiting,
}: {
  onProgress?: (wait: Phase & PlacementQuestionWait, outcome: Progress) => Phase;
  paused?: boolean;
  read: () => Promise<PlacementOutcome>;
  setPhase: Dispatch<SetStateAction<Phase>>;
  waiting: (Phase & PlacementQuestionWait) | null;
}) {
  return usePoll({
    active: waiting !== null && !waiting.arrived && !paused,
    intervalMs: 3000,
    onPoll: async (signal) => {
      const outcome = waiting && (await read());

      if (signal.aborted || !outcome) {
        return;
      }

      if (outcome.status === "failed") {
        throw new Error("The test couldn't be read");
      }

      const answer = () =>
        outcome.status === "ready"
          ? { ...waiting, arrived: outcome }
          : (onProgress?.(waiting, outcome) ?? waiting);

      setPhase((current) => (Object.is(current, waiting) ? answer() : current));
    },
  });
}
