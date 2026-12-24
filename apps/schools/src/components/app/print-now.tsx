"use client";

import { useEffect, useEffectEvent, useRef } from "react";

/** Prints what's beside it as soon as its pictures are there, and says when the window closed. */
export function PrintNow({ onDone }: { onDone: () => void }) {
  const ref = useRef<HTMLSpanElement>(null);
  const done = useEffectEvent(onDone);

  useEffect(() => {
    const closing = new AbortController();
    const { signal } = closing;
    const pictures = [...(ref.current?.parentElement?.querySelectorAll("img") ?? [])];

    // One that doesn't load leaves its room empty, and the words around it still print.
    void Promise.allSettled(pictures.map((picture) => picture.decode())).then(() => {
      if (!signal.aborted) {
        globalThis.addEventListener("afterprint", () => done(), { once: true, signal });
        globalThis.print();
      }
    });

    return () => closing.abort();
  }, []);

  return <span hidden ref={ref} />;
}
