"use client";

import { type CompletionStory } from "@zoonk/core/sessions/completion-story-contract";
import { useCallback } from "react";
import { handOverStory } from "./story-handoff";
import { useContinueStudy, useOpenSession } from "./use-study-navigation";

/**
 * Tells the story of something finished away from the session's screen (a skip that ended a set, a
 * written answer), which then goes on to what's next. Without one it goes on at once.
 */
export function useTellStory() {
  const openSession = useOpenSession();
  const continueStudy = useContinueStudy();

  return useCallback(
    (
      told: { goalId: string | null; story?: CompletionStory | null } & NonNullable<
        Parameters<typeof continueStudy>[0]
      >,
    ): Promise<boolean> => {
      const { goalId, story } = told;

      if (!goalId || !story || story.beats.length === 0) {
        return continueStudy(told);
      }

      openSession({ goalId, limit: null, storyId: handOverStory(story) });
      return Promise.resolve(true);
    },
    [continueStudy, openSession],
  );
}
