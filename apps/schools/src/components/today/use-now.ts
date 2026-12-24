"use client";

import { useEffect, useState } from "react";

const TICK_MS = 20_000;

/** The moment, from the one the page was read at, so the class on now changes by itself. */
export function useNow(asOf: string): number {
  const [now, setNow] = useState(() => Date.parse(asOf));

  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const timer = setInterval(tick, TICK_MS);
    document.addEventListener("visibilitychange", tick);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);

  return now;
}
