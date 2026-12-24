"use client";

import { readPhotoText } from "@/lib/work/student-work-requests";
import { type ShownWorkFile } from "@zoonk/core/schools/work/hand-in-task";
import { useState } from "react";

/** Turns the last photo of a page into words for the box. With nothing to show for it, the photo stays. */
export function usePhotoText(onText: (words: string) => void): {
  /** No more pages are read today, so this one is typed or handed in. */
  isEnough: boolean;
  isReading: boolean;
  readPage: (added: { files: readonly ShownWorkFile[]; workId: string }) => Promise<void>;
  /** Some of what's in the box came from a photo, so it wants a look. */
  wasRead: boolean;
} {
  const [reading, setReading] = useState(0);
  const [wasRead, setWasRead] = useState(false);
  const [isEnough, setIsEnough] = useState(false);

  const readPage = async ({
    files,
    workId,
  }: {
    files: readonly ShownWorkFile[];
    workId: string;
  }) => {
    const page = files.at(-1);

    if (page?.kind !== "photo") {
      return;
    }

    setReading((count) => count + 1);
    const read = await readPhotoText({ name: page.name, workId });
    setReading((count) => count - 1);

    setIsEnough(read.status === "enoughForToday");

    if (read.status === "read") {
      setWasRead(true);
      onText(read.text);
    }
  };

  return { isEnough, isReading: reading > 0, readPage, wasRead };
}
