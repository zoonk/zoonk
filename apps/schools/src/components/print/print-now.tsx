"use client";

import { PrintArea } from "@zoonk/print/print-area";
import { useEffect, useRef } from "react";

/** Opens the print window on what's inside once its pictures are here, and says when it closed. Drawn once for each time. */
export function PrintNow({ children, onDone }: { children: React.ReactNode; onDone: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const onDoneRef = useRef(onDone);

  useEffect(() => {
    onDoneRef.current = onDone;
  });

  useEffect(() => {
    const closed = new AbortController();
    const pictures = [...(ref.current?.querySelectorAll("img") ?? [])];

    // A crest that doesn't load leaves its room empty, and the rest prints without it.
    void Promise.allSettled(pictures.map((picture) => picture.decode())).then(() => {
      if (!closed.signal.aborted) {
        globalThis.addEventListener("afterprint", () => onDoneRef.current(), {
          once: true,
          signal: closed.signal,
        });

        globalThis.print();
      }
    });

    return () => closed.abort();
  }, []);

  return (
    <div className="contents" ref={ref}>
      <PrintArea>{children}</PrintArea>
    </div>
  );
}
