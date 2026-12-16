"use client";

import { onNavigationStart } from "@zoonk/utils/page-visit";
import { useEffect, useEffectEvent } from "react";

export function useCallLeave(onLeave: (background: boolean) => void) {
  const leave = useEffectEvent(onLeave);

  useEffect(() => {
    const exit = () => leave(false);

    const hidden = () => {
      if (document.hidden) {
        leave(true);
      }
    };

    const stop = onNavigationStart(exit);
    document.addEventListener("visibilitychange", hidden);
    globalThis.addEventListener("pagehide", exit);
    globalThis.addEventListener("popstate", exit);

    return () => {
      stop();
      document.removeEventListener("visibilitychange", hidden);
      globalThis.removeEventListener("pagehide", exit);
      globalThis.removeEventListener("popstate", exit);
      exit();
    };
  }, []);
}
