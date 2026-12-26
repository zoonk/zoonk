"use client";

import { useEffect, useRef } from "react";

/**
 * What the browser's print window prints: only this, in its own paper size, without the app around
 * it. The mark leaves when the router hides the page for Back, so another page prints itself.
 */
export function PrintArea({
  children,
  onScreen = "hidden",
}: {
  children: React.ReactNode;
  /** `paper` also shows the sheets on the page, as they'll print. */
  onScreen?: "hidden" | "paper";
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const area = ref.current;
    area?.toggleAttribute("data-prints", true);

    return () => {
      area?.toggleAttribute("data-prints", false);
    };
  }, []);

  return (
    <div data-on-screen={onScreen} data-slot="print-area" ref={ref}>
      {children}
    </div>
  );
}
