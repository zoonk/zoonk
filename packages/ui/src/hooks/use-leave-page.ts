import { useEffect, useState } from "react";

/** The first `pageshow` comes at `load`, when the page a press opened may still be on its way. */
function onShownAgain(listener: () => void): () => void {
  const onShow = (event: PageTransitionEvent) => {
    if (event.persisted) {
      listener();
    }
  };

  globalThis.addEventListener("pageshow", onShow);
  return () => globalThis.removeEventListener("pageshow", onShow);
}

/** Once Back restores the page someone just left, for a button that's busy while its action runs. */
export function untilShownAgain(): Promise<void> {
  return new Promise((resolve) => {
    const stop = onShownAgain(() => {
      stop();
      resolve();
    });
  });
}

/**
 * Opens another document from a button that stays busy while it loads. Going back can restore this
 * page as it was left, so it takes a press again once it's shown.
 */
export function useLeavePage() {
  const [leaving, setLeaving] = useState(false);

  useEffect(() => onShownAgain(() => setLeaving(false)), []);

  const leave = (url: string) => {
    setLeaving(true);
    globalThis.location.assign(url);
  };

  return { leave, leaving };
}
