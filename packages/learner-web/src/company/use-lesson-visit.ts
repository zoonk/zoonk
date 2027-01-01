"use client";

import { type PlayableLibraryLesson } from "@zoonk/core/lesson-player/playable-lesson";
import { useLessonPlayer } from "@zoonk/player/lesson/lesson-player-context";
import { useEffect, useEffectEvent } from "react";
import { type LessonVisit } from "./lesson-visit";

export function useLessonVisit({
  isBack = false,
  isKnown = true,
  steps,
  visit,
}: Pick<PlayableLibraryLesson, "steps"> & {
  /**
   * They opened it before. Said at once: a finish counts only some seconds after the opening, and
   * the end may be a press away.
   */
  isBack?: boolean;
  /** Who they are, or that nobody is signed in. A finish counts only for whoever was seen to open the lesson. */
  isKnown?: boolean;
  visit: LessonVisit | null;
}): { isLast: boolean } {
  const { screen, state } = useLessonPlayer();
  const { engaged } = state;
  const stepId = screen.step?.id;
  const isLast = state.phase === "completed" || stepId === steps.at(-1)?.id;

  useEffect(() => {
    if (stepId) {
      visit?.reach(stepId);
    }

    if (isKnown && (engaged || isBack)) {
      visit?.open();
    }

    if (isKnown && engaged && isLast) {
      visit?.finish();
    }
  }, [engaged, isBack, isKnown, isLast, stepId, visit]);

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
