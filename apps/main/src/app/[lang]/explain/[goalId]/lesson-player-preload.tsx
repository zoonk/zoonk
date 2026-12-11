"use client";

import { useEffect } from "react";
import { preloadLessonPlayer } from "./lesson-player-code";

/** Apart from the player's `dynamic()`, so a page that only warms the player doesn't block on its styles. */
export function LessonPlayerPreload() {
  useEffect(() => {
    preloadLessonPlayer();
  }, []);

  return null;
}
