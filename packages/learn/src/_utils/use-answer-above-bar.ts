"use client";

import { useLayoutEffect, useRef } from "react";

/**
 * What a task's bar adds over the screen when it grows (a verdict's band) must not cover the answer
 * the learner just gave: the screen scrolls by as much as the bar grew. `scroller` is a selector for
 * the bar's ancestor that scrolls; without one the page does.
 */
export function useAnswerAboveBar(scroller?: string) {
  const bar = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const element = bar.current;
    const scrolls = scroller ? element?.closest(scroller) : globalThis;

    if (!element || !scrolls) {
      return;
    }

    const last = { height: element.offsetHeight };

    const observer = new ResizeObserver(() => {
      const height = element.offsetHeight;

      if (height > last.height) {
        scrolls.scrollBy({ top: height - last.height });
      }

      last.height = height;
    });

    observer.observe(element);
    return () => observer.disconnect();
  }, [scroller]);

  return bar;
}
