"use client";

import { useBrowserValue } from "@zoonk/ui/hooks/use-browser-value";
import { useLayoutEffect, useRef } from "react";

/**
 * A task that shows its screens one after another on the same page (a question, then the next,
 * then its end) opens each at the top: the page stays where the learner scrolled the last one,
 * often down at its feedback. Pass what tells the screens apart. A screen the server drew stays
 * where the learner scrolled it before its code arrived: moving it then takes a press from its target.
 */
export function useScreenAtTop(screen: unknown) {
  const hydrates = useBrowserValue(
    () => false,
    () => true,
  );

  const shown = useRef<unknown>(hydrates ? screen : null);

  useLayoutEffect(() => {
    if (shown.current !== screen) {
      shown.current = screen;
      window.scrollTo({ behavior: "instant", top: 0 });
    }
  }, [screen]);
}
