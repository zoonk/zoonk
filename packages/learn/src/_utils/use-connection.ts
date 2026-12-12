"use client";

import { useEffect, useEffectEvent, useRef, useSyncExternalStore } from "react";

function watchConnection(change: () => void) {
  globalThis.addEventListener("online", change);
  globalThis.addEventListener("offline", change);

  return () => {
    globalThis.removeEventListener("online", change);
    globalThis.removeEventListener("offline", change);
  };
}

export function useOffline(retry?: () => void) {
  const offline = useSyncExternalStore(
    watchConnection,
    () => !navigator.onLine,
    () => false,
  );

  const resend = useEffectEvent(() => retry?.());

  const wasOffline = useRef(offline);

  useEffect(() => {
    const reconnected = wasOffline.current && !offline;
    wasOffline.current = offline;

    if (reconnected) {
      resend();
    }
  }, [offline]);

  return offline;
}
