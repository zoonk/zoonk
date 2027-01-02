"use client";

import { askWorker, readFrames } from "@/camera/read-frames";
import { type SheetsReading, type SheetsToRead } from "@/camera/sheets.worker";
import { readFiles } from "@/lib/tests/read-files";
import { safeAsync } from "@zoonk/utils/error";
import { logWarning } from "@zoonk/utils/logger";
import { useEffect, useEffectEvent, useState } from "react";

function openWorker(toRead: SheetsToRead): Worker {
  const worker = new Worker(new URL("../../camera/sheets.worker.ts", import.meta.url), {
    type: "module",
  });

  // oxlint-disable-next-line unicorn/require-post-message-target-origin -- A worker has no other origin to name.
  worker.postMessage(toRead);
  return worker;
}

/** Reads the sheet in front of the camera while `isOn`, and says where it is so it can be drawn over. */
export function useSheetReader({
  isOn,
  onSeen,
  toRead,
  videoRef,
}: {
  isOn: boolean;
  onSeen: (seen: SheetsReading["seen"]) => void;
  toRead: SheetsToRead;
  videoRef: React.RefObject<HTMLVideoElement | null>;
}): SheetsReading | null {
  const [now, setNow] = useState<SheetsReading | null>(null);
  const { pages, test } = toRead;

  const onReading = useEffectEvent((reading: SheetsReading) => {
    setNow(reading);
    onSeen(reading.seen);
  });

  useEffect(() => {
    const video = videoRef.current;

    if (!isOn || !video) {
      return;
    }

    const stopping = new AbortController();
    const worker = openWorker({ pages, test });
    void readFrames<SheetsReading>({ onReading, signal: stopping.signal, video, worker });

    return () => {
      stopping.abort();
      worker.terminate();
      setNow(null);
    };
  }, [isOn, pages, test, videoRef]);

  return now;
}

/** Reads what an office scanner made of a pile, page by page. Says how many pages had no sheet on them. */
export async function readPileFiles({
  files,
  onPage,
  toRead,
}: {
  files: readonly File[];
  onPage: (seen: SheetsReading["seen"]) => boolean;
  toRead: SheetsToRead;
}): Promise<{ missed: number; pages: number }> {
  const worker = openWorker(toRead);
  let [missed, pages] = [0, 0];

  const { error } = await safeAsync(async () => {
    for await (const picture of readFiles(files)) {
      pages += 1;
      const reading = picture && (await askWorker<SheetsReading>(worker, picture));

      if (!reading || !onPage(reading.seen)) {
        missed += 1;
      }
    }
  });

  if (error) {
    logWarning("A file of tests couldn't be read to its end:", error);
    missed += 1;
  }

  worker.terminate();
  return { missed, pages };
}
