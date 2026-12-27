"use client";

import { countLessonAnswers } from "../_utils/lesson-score";
import {
  type LessonCompletionSlotProps,
  useLessonPlayer,
  useLessonPlayerConfig,
} from "../lesson-player-context";

export function useCompletionProps(): LessonCompletionSlotProps | null {
  const { actions, state } = useLessonPlayer();
  const { adapters } = useLessonPlayerConfig();
  const { completion } = state;
  const runId = state.run.status === "started" ? state.run.runId : null;

  if (state.phase !== "completed" || !completion || completion.status === "ready") {
    return null;
  }

  return {
    completion,
    ...countLessonAnswers(state),
    onDismissOffer: async () => {
      const outcome = runId
        ? await adapters.completeLesson({ dismissPlacementOffer: true, runId })
        : null;

      return outcome?.status === "completed";
    },
    onRetry: actions.retryCompletion,
  };
}
