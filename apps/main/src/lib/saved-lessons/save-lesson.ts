"use client";

import { type SaveLessonInput, type SavedLessonState } from "@zoonk/core/saved-lessons/contract";
import { type SaveLesson } from "@zoonk/learn/saved-lessons/use-lesson-saves";
import { postFromBrowser } from "@zoonk/learner-web/lib/api/browser-api";
import { readLearnerSummaryAgain } from "@zoonk/learner-web/lib/learner/learner-store";
import { safeAsync } from "@zoonk/utils/error";

/**
 * From the browser, as a map's save is: a Server Action would expire the learner's tags and render
 * again the screen it's on, a lesson's player included.
 */
async function saveLesson({
  goalId,
  input,
}: {
  goalId: string;
  input: SaveLessonInput;
}): Promise<SavedLessonState | null> {
  const contract = safeAsync(() => import("@zoonk/core/saved-lessons/contract"));

  const response = await postFromBrowser({
    body: input,
    path: `/v1/goals/${encodeURIComponent(goalId)}/saved-lessons`,
  });

  if (!response?.ok) {
    return null;
  }

  const json: unknown = await response.json().catch(() => null);
  const { data: schemas } = await contract;
  return schemas?.savedLessonStateSchema.safeParse(json).data ?? null;
}

/**
 * Any save can add or take away Your lessons in the frame's places, even when they already list it:
 * a read sent before this save, for a removal, may still be on its way.
 */
export function saveLessonIn(goalId: string): SaveLesson {
  return async (input) => {
    const saved = await saveLesson({ goalId, input });

    if (saved !== null) {
      readLearnerSummaryAgain();
    }

    return saved;
  };
}
