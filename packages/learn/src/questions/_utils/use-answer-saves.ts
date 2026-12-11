"use client";

import { useCallback, useRef, useState } from "react";

type SavedAnswer = { answer: unknown; durationMs: number; itemId: string };

/**
 * Saves each answer as it's given, in order, while the next question shows: a test gives no
 * verdict, so nothing waits on a save. A save that fails holds every later one until Try again,
 * and `thenDone` runs its callback once every given answer is saved.
 */
export function useAnswerSaves<Answer extends SavedAnswer>(
  onAnswer: (answer: Answer) => Promise<boolean>,
) {
  const queue = useRef<Answer[]>([]);
  const flushing = useRef(false);
  const whenSaved = useRef<(() => void) | null>(null);
  const [failures, setFailures] = useState(0);
  const [saving, setSaving] = useState(false);

  const flush = useCallback(async () => {
    if (flushing.current) {
      return;
    }

    flushing.current = true;
    setSaving(true);

    while (queue.current.length > 0) {
      const [next] = queue.current;

      // oxlint-disable-next-line no-await-in-loop -- Each answer goes to the question the last one left next.
      const saved = next ? await onAnswer(next).catch(() => false) : true;

      if (!saved) {
        flushing.current = false;
        setSaving(false);
        setFailures((count) => count + 1);
        return;
      }

      queue.current.shift();
    }

    flushing.current = false;
    setSaving(false);
    setFailures(0);
    const done = whenSaved.current;
    whenSaved.current = null;
    done?.();
  }, [onAnswer]);

  return {
    failures,
    retry: () => void flush(),
    save: (answer: Answer) => {
      queue.current.push(answer);
      void flush();
    },
    saving,
    /** Runs `done` once every answer given so far is saved. */
    thenDone: (done: () => void) => {
      if (queue.current.length === 0 && !flushing.current) {
        done();
        return;
      }

      whenSaved.current = done;
    },
  };
}
