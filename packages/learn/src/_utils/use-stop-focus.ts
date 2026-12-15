"use client";

import { useRef } from "react";

/** Writing ends while Today is open. Its button becomes a link to the same lesson. */
export function useStopFocus() {
  const current = useRef<HTMLElement | null>(null);
  const focused = useRef(false);

  return (node: HTMLElement | null) => {
    if (!node) {
      focused.current = current.current === document.activeElement;
    } else if (focused.current && document.activeElement === document.body) {
      node.focus({ preventScroll: true });
    }

    current.current = node;
  };
}
