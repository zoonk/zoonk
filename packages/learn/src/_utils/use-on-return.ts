"use client";

import { useEffect, useEffectEvent } from "react";

/** Runs `onReturn` each time the learner comes back to the page from another tab or app. */
export function useOnReturn(onReturn: () => void): void {
  const returned = useEffectEvent(() => {
    if (document.visibilityState === "visible") {
      onReturn();
    }
  });

  useEffect(() => {
    document.addEventListener("visibilitychange", returned);
    return () => document.removeEventListener("visibilitychange", returned);
  }, []);
}
