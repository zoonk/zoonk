"use client";

import { useLayoutEffect, useRef } from "react";

const ON_ITS_WAY_MS = 500;

/**
 * For what can change under the learner's finger without a press of theirs: a press or an Enter
 * already on its way to the control that was there never reaches the one that took its place. Put
 * the result on `onClickCapture` around the controls.
 */
export function useArrivalGuard(shown: string) {
  const last = useRef(shown);
  const opensAt = useRef(0);

  useLayoutEffect(() => {
    if (last.current !== shown) {
      last.current = shown;
      opensAt.current = performance.now() + ON_ITS_WAY_MS;
    }
  }, [shown]);

  return (event: React.MouseEvent) => {
    if (performance.now() < opensAt.current) {
      event.preventDefault();
      event.stopPropagation();
    }
  };
}
