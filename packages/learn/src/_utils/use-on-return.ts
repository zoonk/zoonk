"use client";

import { useEffect, useEffectEvent, useRef } from "react";

/** Runs `onReturn` when the learner comes back: from another tab or app, or to a page Next.js kept. */
export function useOnReturn(onReturn: () => void): void {
  const left = useRef(false);

  const returned = useEffectEvent(() => {
    if (document.visibilityState === "visible") {
      onReturn();
    }
  });

  useEffect(() => {
    // Next.js runs a kept page's effects again as it shows.
    if (left.current) {
      returned();
    }

    document.addEventListener("visibilitychange", returned);

    return () => {
      left.current = true;
      document.removeEventListener("visibilitychange", returned);
    };
  }, []);
}
