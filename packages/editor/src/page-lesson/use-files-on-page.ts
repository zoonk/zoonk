"use client";

import { useEffect, useEffectEvent } from "react";
import { listMedia } from "./read-picture";

/**
 * Pasted or dropped anywhere on the page, a picture joins the lesson. Pasted words go where they're
 * typed, and a drop on a field that takes files is that field's.
 */
export function useFilesOnPage(onFiles: (files: File[]) => void) {
  const take = useEffectEvent((event: ClipboardEvent | DragEvent) => {
    const files =
      event instanceof DragEvent ? event.dataTransfer?.files : event.clipboardData?.files;

    const media = listMedia(files ?? []);
    const isFields = event.target instanceof HTMLInputElement && event.target.type === "file";

    if (media.length > 0 && !isFields) {
      event.preventDefault();
      onFiles(media);
    }
  });

  useEffect(() => {
    // Without it the browser opens the file in the page's place.
    const allow = (event: DragEvent) => event.preventDefault();
    document.addEventListener("dragover", allow);
    document.addEventListener("drop", take);
    document.addEventListener("paste", take);

    return () => {
      document.removeEventListener("dragover", allow);
      document.removeEventListener("drop", take);
      document.removeEventListener("paste", take);
    };
  }, []);
}
