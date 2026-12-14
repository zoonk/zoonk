"use client";

import { useEffect, useRef } from "react";
import { isFocusLost } from "../../_utils/is-focus-lost";

/** Moves focus to the stage's title as each new screen opens, so a screen reader says where it is. */
export function useTitleFocus(index: number) {
  const stage = useRef<HTMLDivElement>(null);
  const shown = useRef(index);

  useEffect(() => {
    if (shown.current === index && !isFocusLost(document.activeElement)) {
      return;
    }

    shown.current = index;

    stage.current
      ?.querySelector<HTMLElement>("[data-slot=stage-title]")
      ?.focus({ preventScroll: true });
  }, [index]);

  return stage;
}
