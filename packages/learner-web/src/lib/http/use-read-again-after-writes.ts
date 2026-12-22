"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useState } from "react";
import { hasUntakenAppWrites, takeSettledAppWrites } from "./app-write-ledger";

/** Past this, the page's read is likely lost, so the learner goes on with the copy they have. */
const READ_AGAIN_PATIENCE_MS = 5000;

/**
 * The router opens a task screen from its copy of a visit up to five minutes old, which can predate
 * the learner's writes. `RefreshStalePages` reads only the frame's pages again, so a task screen
 * does so here each time it opens. True while a copy older than those writes waits for the read.
 */
export function useReadAgainAfterWrites(copy: unknown): boolean {
  const router = useRouter();
  const pathname = usePathname();

  const [older, setOlder] = useState(() =>
    hasUntakenAppWrites({ to: pathname }) ? { copy } : null,
  );

  if (older && older.copy !== copy) {
    setOlder(null);
  }

  const waiting = older !== null;

  const readAgainIfWritten = useEffectEvent(async () => {
    if ((await takeSettledAppWrites({ to: pathname })) || waiting) {
      router.refresh();
    }
  });

  useEffect(() => {
    void readAgainIfWritten();
  }, []);

  useEffect(() => {
    if (!waiting) {
      return;
    }

    const timer = setTimeout(() => setOlder(null), READ_AGAIN_PATIENCE_MS);
    return () => clearTimeout(timer);
  }, [waiting]);

  return waiting;
}
