"use client";

import { useState } from "react";
import { usePoll } from "../_utils/use-poll";
import { type LessonReadiness } from "./session-types";
import { type ShownLesson, getShownLesson } from "./shown-lesson";

const READINESS_CHECK_MS = 5000;

export function useLessonReadiness({
  actions,
  enabled,
  generationId,
  lesson,
  lessonId,
}: ShownLesson & {
  actions: {
    readLesson?: (lessonId: string) => Promise<LessonReadiness | null>;
    refresh: () => void;
  };
  enabled: boolean;
  lessonId: string | null;
}) {
  // A refresh can change the saved status while the same run's live answer still stands.
  const attempt = generationId === null ? lesson : `run:${generationId}`;
  const key = `${lessonId ?? ""}:${attempt}`;
  const [answer, setAnswer] = useState<{ key: string; read: LessonReadiness } | null>(null);
  const [ended, setEnded] = useState<string | null>(null);
  const read = answer?.key === key ? answer.read : null;
  const runEnded = ended === key;
  const shown = getShownLesson({ generationId, lesson, read, runEnded });
  const readLesson = actions.readLesson;

  const poll = usePoll({
    active: enabled && lessonId !== null && readLesson !== undefined && shown.lesson !== "ready",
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

      const after = getShownLesson({ generationId, lesson, read: next, runEnded });
      setAnswer({ key, read: next });

      // A new run to follow changes nothing the day shows, and a written lesson moves on through the
      // caller's ready hold, so a learner using the wait isn't pulled out of it.
      if (next.setAside || (after.lesson !== shown.lesson && after.lesson !== "ready")) {
        actions.refresh();
      }
    },
    timeoutMs: Number.POSITIVE_INFINITY,
  });

  return {
    ...shown,
    check: poll.restart,
    runEnded: () => {
      setEnded(key);
      poll.restart();
    },
    setAside: read?.setAside ?? false,
    written: read?.status === "ready",
  };
}
