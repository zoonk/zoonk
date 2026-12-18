"use client";

import { type SaveLessonInput, type SavedLessonState } from "@zoonk/core/saved-lessons/contract";
import { useExtracted } from "next-intl";
import { useHearMissions } from "../missions/mission-done-context";
import { useSaves } from "../saves/use-saves";

/** Resolves to the lesson's state now, or null when it couldn't be stored. */
export type SaveLesson = (input: SaveLessonInput) => Promise<SavedLessonState | null>;

export function useLessonSaves(save: SaveLesson) {
  const t = useExtracted();
  const hear = useHearMissions();

  return useSaves<string>({
    failed: {
      remove: t({
        description: "Taking the lesson out of the saved lessons didn't work, so it's still saved.",
        message: "Couldn’t remove this lesson. Try again.",
      }),
      save: t("Couldn’t save this lesson. Try again."),
    },
    keyOf: (lessonId) => lessonId,
    save: async (lessonId, saved) => {
      const state = await hear(save({ lessonId, saved }));
      return state?.saved ?? null;
    },
  });
}

export type LessonSaves = ReturnType<typeof useLessonSaves>;
