"use client";

import { useEffect, useRef } from "react";

/** Moves focus to the stage's title as each new screen opens, so a screen reader says where it is. */
export function useTitleFocus(index: number) {
  const stage = useRef<HTMLDivElement>(null);
  const shown = useRef(index);

  useEffect(() => {
    if (shown.current === index) {
      return;
    }

    shown.current = index;

    stage.current
      ?.querySelector<HTMLElement>("[data-slot=stage-title]")
      ?.focus({ preventScroll: true });
  }, [index]);

  return stage;
}
