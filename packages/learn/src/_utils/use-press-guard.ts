"use client";

import { useLayoutEffect, useRef } from "react";

/** Nobody sees what came up and presses it this fast, so a press in that time was for what was there. */
const UNSEEN_MS = 400;

export type PressGuard = Required<
  Pick<React.DOMAttributes<HTMLElement>, "onClickCapture" | "onPointerDownCapture">
>;

/**
 * Keeps a press meant for the controls that were there from landing on the ones that took their
 * place (`shown` tells them apart): spread the result around those controls. When the press was
 * made decides, since a slow phone can deliver a tap long after it.
 *
 * After the learner's own change, only a touch is held back, and only when a touch on these controls
 * made the change: two quick touches are two clicks, while a mouse says which click is the second, a
 * quick key is meant, and a touch elsewhere (the bar's Back) leaves nothing on its way here. What
 * `arrives` changes by itself, so a click or an Enter on its way is held back too. `takesRepeats` is
 * for controls someone may press as fast as they like, such as Continue.
 */
export function usePressGuard(
  shown: string,
  { arrives = false, takesRepeats = false }: { arrives?: boolean; takesRepeats?: boolean } = {},
): PressGuard {
  const last = useRef(shown);
  const seenAt = useRef(0);
  const down = useRef<{ at: number; byTouch: boolean } | null>(null);
  const touchedOn = useRef<string | null>(null);

  useLayoutEffect(() => {
    if (last.current !== shown) {
      const touched = touchedOn.current === last.current;
      last.current = shown;
      touchedOn.current = null;
      seenAt.current = arrives || touched ? performance.now() + UNSEEN_MS : 0;
    }
  }, [arrives, shown]);

  return {
    onClickCapture: (event) => {
      // A key's click, or a screen reader's, has no pointer of its own.
      const pointer = event.detail === 0 ? null : down.current;
      // iPhone Safari stamps a click as it delivers it, and a later tap's down can come before this click.
      const madeAt = Math.min(pointer?.at ?? event.timeStamp, event.timeStamp);

      if (madeAt < seenAt.current && (arrives || pointer?.byTouch)) {
        dropPress(event);
      } else if (pointer?.byTouch) {
        touchedOn.current = last.current;
      } else if (!takesRepeats) {
        ignoreRepeatClick(event);
      }
    },
    // WebKit can report a touch as a mouse click. Pointer down still knows what the learner used.
    onPointerDownCapture: (event) => {
      down.current = { at: event.timeStamp, byTouch: event.pointerType === "touch" };
    },
  };
}

function dropPress(event: React.MouseEvent) {
  event.preventDefault();
  event.stopPropagation();
}

/** The second click of a double click never presses what the first one brought. */
export function ignoreRepeatClick(event: React.MouseEvent) {
  if (event.detail > 1) {
    dropPress(event);
  }
}
