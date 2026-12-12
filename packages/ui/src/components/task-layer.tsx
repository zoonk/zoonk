"use client";

import { useLayoutEffect, useRef } from "react";

/** A hidden route stays in the document. Only the visible task takes over the frame. */
export function TaskLayer({ children }: { children: React.ReactNode }) {
  const layer = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const node = layer.current;

    if (!node) {
      return;
    }

    node.dataset.taskLayer = "";

    return () => {
      delete node.dataset.taskLayer;
    };
  }, []);

  return (
    <div data-task-layer="" ref={layer}>
      {children}
    </div>
  );
}
