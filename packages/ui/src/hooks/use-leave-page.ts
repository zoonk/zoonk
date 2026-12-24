import { useState } from "react";

/** Longer than any page of ours takes to answer, so by then the browser has stopped trying. */
const STOPPED_MS = 15_000;

/**
 * Once the page someone was leaving is what they have in front of them again: Back restored it, or
 * the browser stopped before the next one came, which no event tells.
 */
export function untilStillHere(): Promise<void> {
  return new Promise((resolve) => {
    const settle = () => {
      clearTimeout(timer);
      globalThis.removeEventListener("pageshow", onShow);
      resolve();
    };

    // The first `pageshow` comes at `load`, when the page a press opened may still be on its way.
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        settle();
      }
    };

    const timer = setTimeout(settle, STOPPED_MS);
    globalThis.addEventListener("pageshow", onShow);
  });
}

/**
 * Opens another document from a button that stays busy while it loads. It takes a press again if the
 * person is still, or again, on this page.
 */
export function useLeavePage() {
  const [leaving, setLeaving] = useState(false);

  const leave = (url: string) => {
    setLeaving(true);
    globalThis.location.assign(url);

    void untilStillHere().then(() => setLeaving(false));
  };

  return { leave, leaving };
}
