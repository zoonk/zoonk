"use client";

import { useCallback, useRef } from "react";
import { focusWhenLost, isFocusLost } from "../../_utils/is-focus-lost";

const TITLE = "[data-slot=stage-title]";

/** A screen that draws its own frame (Up next) gives this its stage, so its title takes focus too. */
export function focusTitleWhenLost(stage: HTMLElement | null) {
  focusWhenLost(stage?.querySelector<HTMLElement>(TITLE) ?? null);
}

/**
 * Moves focus to the stage's title as each new screen draws, so a screen reader says where it is.
 * A screen's code can arrive after the story opens, so the screen calls `onScreenDrawn` once its
 * title is on the page.
 */
export function useTitleFocus(index: number) {
  const stage = useRef<HTMLDivElement>(null);
  const shown = useRef(index);

  const onScreenDrawn = useCallback(() => {
    if (shown.current === index && !isFocusLost(document.activeElement)) {
      return;
    }

    shown.current = index;

    stage.current?.querySelector<HTMLElement>(TITLE)?.focus({ preventScroll: true });
  }, [index]);

  return { onScreenDrawn, stage };
}
