import { useEffect, useState } from "react";

/**
 * Opens another document from a button that stays busy while it loads. Going back can restore this
 * page as it was left, so it takes a press again once it's shown.
 */
export function useLeavePage() {
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    // The first `pageshow` comes at `load`, when the page a press opened may still be on its way.
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        setLeaving(false);
      }
    };

    globalThis.addEventListener("pageshow", onShow);
    return () => globalThis.removeEventListener("pageshow", onShow);
  }, []);

  const leave = (url: string) => {
    setLeaving(true);
    globalThis.location.assign(url);
  };

  return { leave, leaving };
}
