"use client";

import { type PlayableLibraryLesson } from "@zoonk/core/lesson-player/playable-lesson";
import { useLessonPlayer } from "@zoonk/player/lesson/lesson-player-context";
import { useEffect, useEffectEvent } from "react";
import { type LessonVisit } from "./lesson-visit";

/** Tells the visit how far the lesson on screen got, and that its reader left. */
export function useLessonVisit({
  steps,
  visit,
}: Pick<PlayableLibraryLesson, "steps"> & { visit: LessonVisit | null }): { isLast: boolean } {
  const { screen, state } = useLessonPlayer();
  const { engaged } = state;
  const stepId = screen.step?.id;
  const isLast = state.phase === "completed" || stepId === steps.at(-1)?.id;

  useEffect(() => {
    if (stepId) {
      visit?.reach(stepId);
    }

    if (engaged) {
      visit?.open();
    }

    if (engaged && isLast) {
      visit?.finish();
    }
  }, [engaged, isLast, stepId, visit]);

  const leave = useEffectEvent(() => visit?.leave());

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden") {
        leave();
      }
    };

    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("pagehide", leave);

    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("pagehide", leave);
      leave();
    };
  }, []);

  return { isLast };
}
