"use client";

import { holdPlayback } from "@zoonk/ui/lib/audio-session";
import { useCallback, useEffect, useRef } from "react";

/** Call the returned function in the tap that asks for a sound; leaving the screen lets go. */
export function useHoldPlayback(): () => void {
  const release = useRef<(() => void) | null>(null);

  useEffect(
    () => () => {
      release.current?.();
      release.current = null;
    },
    [],
  );

  return useCallback(() => {
    release.current ??= holdPlayback();
  }, []);
}
