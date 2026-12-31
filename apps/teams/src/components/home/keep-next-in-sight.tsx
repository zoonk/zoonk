"use client";

import { useEffect, useRef } from "react";

/** A road longer than the screen opens on where they are. Down a phone it's all there, so nothing moves. */
export function KeepNextInSight({ children }: { children: React.ReactNode }) {
  const road = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const next = road.current?.querySelector<HTMLElement>("[aria-current=step]");
    const strip = next?.closest("ol")?.parentElement;

    if (next && strip && strip.scrollWidth > strip.clientWidth) {
      strip.scrollLeft = next.offsetLeft - (strip.clientWidth - next.offsetWidth) / 2;
    }
  }, []);

  return <div ref={road}>{children}</div>;
}
