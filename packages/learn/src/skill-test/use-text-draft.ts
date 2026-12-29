"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { deviceStorage } from "../_utils/device-storage";
import { useOffline } from "../_utils/use-connection";

const SAVE_AFTER_MS = 1500;

function draftKey(id: string) {
  return `zoonk-skill-test-text-${id}`;
}

/** What was sent never opens again. */
export function forgetTextDraft(id: string) {
  deviceStorage.remove(draftKey(id));
}

/**
 * Saves a test's text as it's written, so it opens on any device. The words a save didn't take yet
 * stay on this one, and win over an older save when the page opens again.
 */
export function useTextDraft({
  id,
  save,
  saved,
}: {
  id: string;
  save: (text: string) => Promise<boolean>;
  saved: string;
}) {
  const [text, setText] = useState(saved);
  /** What no save has taken yet. */
  const [kept, setKept] = useState<string | null>(null);
  const latest = useRef(saved);

  const restore = useEffectEvent(() => {
    const onDevice = deviceStorage.get(draftKey(id));

    if (onDevice !== null && onDevice !== latest.current) {
      latest.current = onDevice;
      setText(onDevice);
      setKept(onDevice);
    }
  });

  useEffect(() => restore(), []);

  const flush = async () => {
    const sent = latest.current;
    const isSaved = await save(sent).catch(() => false);

    if (isSaved && latest.current === sent) {
      deviceStorage.remove(draftKey(id));
      setKept(null);
    }

    return isSaved;
  };

  const flushKept = useEffectEvent(() => flush());

  useEffect(() => {
    if (kept === null) {
      return;
    }

    const timer = setTimeout(() => void flushKept(), SAVE_AFTER_MS);
    return () => clearTimeout(timer);
  }, [kept]);

  useOffline(() => kept !== null && void flush());

  return {
    beforeExit: () => (kept === null ? null : flush()),
    text,
    write: (next: string) => {
      latest.current = next;
      deviceStorage.set(draftKey(id), next);
      setText(next);
      setKept(next);
    },
  };
}
