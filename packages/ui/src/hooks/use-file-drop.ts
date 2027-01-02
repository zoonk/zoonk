"use client";

import { useState } from "react";

/** What makes a box take files dropped anywhere on it. It's `data-dragging` while they're held above it. */
export function useFileDrop(onFiles: ((files: File[]) => void) | undefined) {
  const [isOver, setIsOver] = useState(false);
  const takes = (transfer: DataTransfer) => onFiles && transfer.types.includes("Files");

  return {
    "data-dragging": isOver || undefined,
    onDragLeave: (event: React.DragEvent) => {
      const into = event.relatedTarget;

      if (!(into instanceof Node && event.currentTarget.contains(into))) {
        setIsOver(false);
      }
    },
    onDragOver: (event: React.DragEvent) => {
      if (takes(event.dataTransfer)) {
        event.preventDefault();
        setIsOver(true);
      }
    },
    onDrop: (event: React.DragEvent) => {
      setIsOver(false);

      if (takes(event.dataTransfer)) {
        event.preventDefault();
        onFiles?.([...event.dataTransfer.files]);
      }
    },
  };
}
