"use client";

import { useEffect, useEffectEvent } from "react";

/** A tab closed now would lose what its page shows as done, so the browser asks first. */
export function useAskBeforeLeaving(isUnsaved: () => boolean) {
  const ask = useEffectEvent((event: BeforeUnloadEvent) => {
    if (isUnsaved()) {
      event.preventDefault();
    }
  });

  useEffect(() => {
    const listen = (event: BeforeUnloadEvent) => ask(event);
    globalThis.addEventListener("beforeunload", listen);
    return () => globalThis.removeEventListener("beforeunload", listen);
  }, []);
}
