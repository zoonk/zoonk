"use client";

import { onNavigationStart } from "@zoonk/utils/page-visit";
import { useEffect, useEffectEvent } from "react";

export function useCallLeave(onLeave: (background: boolean) => void) {
  const leave = useEffectEvent(onLeave);

  useEffect(() => {
    const exit = () => leave(false);

    const pageHide = () => leave(true);

    const hidden = () => {
      if (document.hidden) {
        pageHide();
      }
    };

    const stop = onNavigationStart(exit);
    document.addEventListener("visibilitychange", hidden);
    globalThis.addEventListener("pagehide", pageHide);
    globalThis.addEventListener("popstate", exit);

    return () => {
      stop();
      document.removeEventListener("visibilitychange", hidden);
      globalThis.removeEventListener("pagehide", pageHide);
      globalThis.removeEventListener("popstate", exit);
      exit();
    };
  }, []);
}
