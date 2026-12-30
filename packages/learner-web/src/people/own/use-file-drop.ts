"use client";

import { useEffect, useEffectEvent, useState } from "react";

function hasFiles(event: DragEvent): boolean {
  return event.dataTransfer?.types.includes("Files") ?? false;
}

/** A file dropped anywhere on the page. True while one is held over it. */
export function useFileDrop({
  isOn,
  onFile,
}: {
  isOn: boolean;
  onFile: (file: File) => void;
}): boolean {
  const [isOver, setIsOver] = useState(false);
  const drop = useEffectEvent(onFile);

  useEffect(() => {
    if (!isOn) {
      return;
    }

    const over = (event: DragEvent) => {
      if (hasFiles(event)) {
        // Without this the browser opens the file in the page's place.
        event.preventDefault();
        setIsOver(true);
      }
    };

    const leave = (event: DragEvent) => {
      if (!event.relatedTarget) {
        setIsOver(false);
      }
    };

    const take = (event: DragEvent) => {
      if (!hasFiles(event)) {
        return;
      }

      event.preventDefault();
      setIsOver(false);
      const file = event.dataTransfer?.files[0];

      if (file) {
        drop(file);
      }
    };

    document.addEventListener("dragover", over);
    document.addEventListener("dragleave", leave);
    document.addEventListener("drop", take);

    return () => {
      document.removeEventListener("dragover", over);
      document.removeEventListener("dragleave", leave);
      document.removeEventListener("drop", take);
    };
  }, [isOn]);

  return isOver;
}
