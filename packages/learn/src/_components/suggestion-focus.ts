"use client";

import { useEffect, useRef } from "react";

export type Answered = boolean | string;

export function useFocusOnAnswer({
  answered,
  focusOnMount,
  section,
}: {
  answered: Answered;
  focusOnMount: boolean;
  section: React.RefObject<HTMLElement | null>;
}) {
  const previous = useRef(focusOnMount ? null : answered);

  useEffect(() => {
    if ((answered || focusOnMount) && answered !== previous.current) {
      section.current?.focus();
    }

    previous.current = answered;
  }, [answered, focusOnMount, section]);
}

/** `target` is told which control left, as it was when it last had focus. */
export function useFocusOnRemovedControl(
  section: React.RefObject<HTMLElement | null>,
  target: (removed: Element) => HTMLElement | null = () => section.current,
) {
  const control = useRef<Element | null>(null);

  useEffect(() => {
    const element = section.current;

    const remember = (event: FocusEvent) => {
      control.current = event.target instanceof Element ? event.target : null;
    };

    element?.addEventListener("focusin", remember);
    return () => element?.removeEventListener("focusin", remember);
  }, [section]);

  useEffect(() => {
    const lost = document.activeElement === document.body;

    if (lost && control.current && !control.current.isConnected) {
      target(control.current)?.focus();
    }
  });
}

/**
 * Where focus goes when a control leaves a bottom bar's verdict: after its line's action
 * (`VerdictBarAction`), to the new verdict when it takes focus, so it's read once; otherwise to the
 * verdict's next control, or the screen's main action.
 */
export function findNextBarControl(
  section: HTMLElement | null,
  removed: Element,
): HTMLElement | null {
  const verdict = removed.matches("[data-slot=verdict-action]")
    ? section?.querySelector<HTMLElement>("[data-slot=verdict-word][tabindex]")
    : null;

  return (
    verdict ??
    section?.querySelector<HTMLElement>("button:not(:disabled)") ??
    section?.closest("[data-slot=bottom-bar]")?.querySelector<HTMLElement>("[data-enter]") ??
    null
  );
}
