"use client";

import { useEffect, useRef } from "react";

/**
 * Leaving by any route saves the latest edit: the tab hidden or closed, with a request that
 * outlives the page; the connection back; or the screen closed inside the app.
 */
export function useSaveOnLeave(flush: (options?: { keepalive?: boolean }) => Promise<unknown>) {
  const latest = useRef(flush);

  useEffect(() => {
    latest.current = flush;
  });

  useEffect(() => {
    const onHidden = () => {
      if (document.visibilityState === "hidden") {
        void latest.current({ keepalive: true });
      }
    };

    const onPageHide = () => void latest.current({ keepalive: true });
    const onOnline = () => void latest.current();

    document.addEventListener("visibilitychange", onHidden);
    globalThis.addEventListener("pagehide", onPageHide);
    globalThis.addEventListener("online", onOnline);

    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      globalThis.removeEventListener("pagehide", onPageHide);
      globalThis.removeEventListener("online", onOnline);
      void latest.current();
    };
  }, []);
}
