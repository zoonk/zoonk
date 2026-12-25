"use client";

import { useState } from "react";
import { useOnReturn } from "../_utils/use-on-return";
import { usePoll } from "../_utils/use-poll";
import { type LessonReadiness } from "./session-types";
import { type ShownLesson, getShownLesson } from "./shown-lesson";

const READINESS_CHECK_MS = 5000;

/** `stale` once the learner left and came back: it still shows, and is asked again. */
type Answer = { key: string; read: LessonReadiness; stale: boolean };

/**
 * Asks how a lesson that isn't written stands, and keeps asking while a run writes it. Nothing changes
 * any other answer but a tap, here or on another device, so after one it's asked again only when the
 * learner taps (`attempt`) or comes back to the page.
 */
export function useLessonReadiness({
  actions,
  attempt = 0,
  enabled,
  generationId,
  lesson,
  lessonId,
}: ShownLesson & {
  actions: {
    readLesson?: (lessonId: string) => Promise<LessonReadiness | null>;
    refresh: () => void;
  };
  /** Counts the learner's taps, since a new one can join the run the last answer was about. */
  attempt?: number;
  enabled: boolean;
  lessonId: string | null;
}) {
  // A refresh can change the saved status while the same run's live answer still stands.
  const awaited = generationId === null ? lesson : `run:${generationId}`;
  const key = `${lessonId ?? ""}:${attempt}:${awaited}`;
  const [last, setLast] = useState<Answer | null>(null);
  const answer = last?.key === key ? last : null;
  const read = answer?.read ?? null;
  const shown = getShownLesson({ generationId, lesson, read });
  const settled = answer !== null && !answer.stale && shown.lesson !== "writing";
  const readLesson = actions.readLesson;

  const poll = usePoll({
    active:
      enabled && lesson !== "ready" && !settled && lessonId !== null && readLesson !== undefined,
    intervalMs: READINESS_CHECK_MS,
    key,
    onPoll: async (signal) => {
      if (!lessonId || !readLesson) {
        return;
      }

      const next = await readLesson(lessonId);

      if (signal.aborted || !next) {
        return;
      }

      const after = getShownLesson({ generationId, lesson, read: next });
      setLast({ key, read: next, stale: false });

      // A new run to follow changes nothing the day shows, and a written lesson moves on through the
      // caller's ready hold, so a learner using the wait isn't pulled out of it.
      if (next.setAside || (after.lesson !== shown.lesson && after.lesson !== "ready")) {
        actions.refresh();
      }
    },
    // The server ends a run that stops reporting, and a slow one is still writing.
    timeoutMs: Number.POSITIVE_INFINITY,
  });

  useOnReturn(() => {
    setLast((current) => current && { ...current, stale: true });
    poll.restart();
  });

  return {
    ...shown,
    check: poll.restart,
    setAside: read?.setAside ?? false,
    written: read?.status === "ready",
  };
}
