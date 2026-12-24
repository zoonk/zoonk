"use client";

import { useEffect, useRef } from "react";

/** The words somebody came to read. A long page opens where they are. */
export function RuleMark({ children }: { children: string }) {
  const mark = useRef<HTMLElement>(null);

  useEffect(() => {
    mark.current?.scrollIntoView({ block: "center" });
  }, []);

  return (
    <mark
      className="bg-warning/15 text-foreground rounded-meter scroll-my-24 box-decoration-clone"
      ref={mark}
    >
      {children}
    </mark>
  );
}
