"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { focusLessonAfterTurn } from "./_utils/lesson-focus";
import { useLessonPlayer } from "./lesson-player-context";

/**
 * For a screen whose last move is its answer, such as a match board's last pair: the returned
 * function asks for a check, which runs once that answer has reached the lesson, since the lesson
 * checks the one it holds, and then hands focus to the screen's main action. `answer` is what the
 * lesson holds, or nothing while it isn't one to check.
 */
export function useCheckWhenAnswered(answer: unknown): () => void {
  const { actions } = useLessonPlayer();
  const check = useEffectEvent(actions.check);
  const asked = useRef(false);

  useEffect(() => {
    if (asked.current && answer) {
      asked.current = false;
      check();
      focusLessonAfterTurn();
    }
  }, [answer]);

  return () => {
    asked.current = true;
  };
}
