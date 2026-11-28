"use client";

import { useEffect, useRef, useState } from "react";

/**
 * One run at a time of the code in an editor. A result counts only for the exact code it ran: next
 * to other code it's stale and gives no answer, and changing the code back makes it count again.
 */
export function useEditorRun<Answer>({
  isChecked,
  onAnswerChange,
}: {
  isChecked: boolean;
  onAnswerChange: (answer: Answer | null) => void;
}) {
  const runs = useRef(0);
  const active = useRef<number | null>(null);
  /** Null until the learner changes the code the screen opened with. */
  const edited = useRef<string | null>(null);
  /** The result on screen: the code it ran, or null for one the screen opened with, and its answer. */
  const shown = useRef<{ answer: Answer | null; code: string | null }>({
    answer: null,
    code: null,
  });

  const [isRunning, setIsRunning] = useState(false);
  const [isStale, setIsStale] = useState(false);

  useEffect(
    () => () => {
      active.current = null;
      setIsRunning(false);
    },
    [],
  );

  // A run still going at Check ends unseen, so the checked answer keeps the output it was graded on.
  useEffect(() => {
    if (isChecked) {
      active.current = null;
    }
  }, [isChecked]);

  function settle() {
    const current = edited.current === null || edited.current === shown.current.code;
    setIsStale(!current);
    onAnswerChange(current ? shown.current.answer : null);
  }

  function edit(code: string) {
    edited.current = code;
    settle();
  }

  function show(code: string, answer: Answer | null) {
    shown.current = { answer, code };
    settle();
  }

  function start(): number | null {
    if (active.current !== null) {
      return null;
    }

    runs.current += 1;
    active.current = runs.current;
    setIsRunning(true);
    return runs.current;
  }

  /** False when the run ends unseen, since the screen went away or was checked. */
  function finish(run: number): boolean {
    if (active.current !== run) {
      if (active.current === null) {
        setIsRunning(false);
      }

      return false;
    }

    active.current = null;
    setIsRunning(false);
    return true;
  }

  /** False once the screen went away or was checked, so a run still waiting stops. */
  function isActive(run: number): boolean {
    return active.current === run;
  }

  return { edit, finish, isActive, isRunning, isStale, show, start };
}
