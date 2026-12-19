"use client";

import { useEffect, useEffectEvent, useRef } from "react";
import { useLessonPlayer } from "../lesson/lesson-player-context";

export function PreviewAction({
  action,
  enabled,
}: {
  action: "check" | "continue";
  enabled: boolean;
}) {
  const { actions } = useLessonPlayer();
  const played = useRef(false);
  const play = useEffectEvent(actions[action]);

  useEffect(() => {
    if (enabled && !played.current) {
      played.current = true;
      play();
    }
  }, [enabled]);

  return null;
}
