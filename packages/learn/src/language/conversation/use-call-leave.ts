"use client";

import { useEffect, useEffectEvent } from "react";
import { useNavigationListener } from "../../learn-context";

export function useCallLeave(onLeave: (background: boolean) => void) {
  const listen = useNavigationListener();
  const leave = useEffectEvent(onLeave);

  useEffect(() => {
    const exit = () => leave(false);

    const hidden = () => {
      if (document.hidden) {
        leave(true);
      }
    };

    const stop = listen?.(exit);
    document.addEventListener("visibilitychange", hidden);
    globalThis.addEventListener("pagehide", exit);
    globalThis.addEventListener("popstate", exit);

    return () => {
      stop?.();
      document.removeEventListener("visibilitychange", hidden);
      globalThis.removeEventListener("pagehide", exit);
      globalThis.removeEventListener("popstate", exit);
      exit();
    };
  }, [listen]);
}
