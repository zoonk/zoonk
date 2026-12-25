"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { useLessonPlayer } from "../lesson/lesson-player-context";

export function PreviewAction({ enabled }: { enabled: boolean }) {
  const { actions } = useLessonPlayer();
  const played = useRef(false);
  const play = useEffectEvent(actions.check);

  useEffect(() => {
    if (enabled && !played.current) {
      played.current = true;
      play();
    }
  }, [enabled]);

  return null;
}
