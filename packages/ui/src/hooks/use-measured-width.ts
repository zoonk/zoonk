"use client";

import { useLayoutEffect, useRef, useState } from "react";

const PHONE_CONTENT_WIDTH = 318;

export function useMeasuredWidth<TElement extends HTMLElement>(fallback = PHONE_CONTENT_WIDTH) {
  const ref = useRef<TElement>(null);
  const [width, setWidth] = useState<number>();

  useLayoutEffect(() => {
    const element = ref.current;

    if (!element) {
      return;
    }

    function updateWidth(contentWidth: number) {
      const next = Math.round(contentWidth);

      if (next > 0) {
        setWidth(next);
      }
    }

    const { paddingLeft, paddingRight } = getComputedStyle(element);

    updateWidth(
      element.clientWidth -
        Number(paddingLeft.replace("px", "")) -
        Number(paddingRight.replace("px", "")),
    );

    const observer = new ResizeObserver(([entry]) => updateWidth(entry?.contentRect.width ?? 0));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return { measured: width !== undefined, ref, width: width ?? fallback };
}
