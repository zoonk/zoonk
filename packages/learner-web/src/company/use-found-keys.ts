"use client";

import { useRef } from "react";

const STEPS: Partial<Record<string, number>> = { ArrowDown: 1, ArrowUp: -1 };

/** Enter opens the first thing a search found, and the arrows go through them and back to the field. */
export function useFoundKeys() {
  const results = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLElement>(null);

  function onKeyDown(event: React.KeyboardEvent<HTMLElement>) {
    const links = [...(results.current?.querySelectorAll("a") ?? [])];
    const at = links.findIndex((link) => link.contains(document.activeElement));
    const step = STEPS[event.key];

    if (event.nativeEvent.isComposing || links.length === 0) {
      return;
    }

    if (at === -1) {
      field.current = event.currentTarget;
    }

    if (step !== undefined) {
      event.preventDefault();
      (links[at + step] ?? (step < 0 ? field.current : links[at]))?.focus();
    } else if (event.key === "Enter" && at === -1) {
      event.preventDefault();
      links[0]?.click();
    }
  }

  return { onKeyDown, results };
}
