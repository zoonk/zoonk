"use client";

import { useMeasuredWidth } from "@zoonk/ui/hooks/use-measured-width";
import { type RefObject, useLayoutEffect, useState } from "react";

export const LABEL_FONT_SIZE = 12;

/**
 * Charts are laid out for 12px labels. A larger browser text size scales the whole drawing, the way
 * zoom does, so names and numbers keep the room the layout gave them.
 */
function useTextScale(ref: RefObject<HTMLElement | null>): number {
  const [scale, setScale] = useState(1);

  useLayoutEffect(() => {
    if (ref.current) {
      setScale(Number(getComputedStyle(ref.current).fontSize.replace("px", "")) / LABEL_FONT_SIZE);
    }
  }, [ref]);

  return scale;
}

export function useChartSize() {
  const { measured, ref, width: boxWidth } = useMeasuredWidth<HTMLDivElement>();
  const scale = useTextScale(ref);

  return { boxWidth, measured, ref, scale, width: boxWidth / scale };
}

export type ChartSize = ReturnType<typeof useChartSize>;
