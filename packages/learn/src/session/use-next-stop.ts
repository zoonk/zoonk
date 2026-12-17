"use client";

import { type HeldStart } from "@zoonk/core/sessions/next-hold-contract";
import { type LessonLimit, needsAccount, useLiveLimit } from "../_components/help-limit-notice";
import { type LessonNotWritten } from "../_components/lesson-not-written-notice";
import { type NextStopState } from "../_components/stops-line";
import { useVisibleWait } from "../generation/use-visible-wait";
import { useLearnAnalytics } from "../learn-context";
import { type NextStopLesson, type NextStopView } from "./next-stop-screen";
import { useWrittenWhileWaiting } from "./next-stop-wait";
import { type LessonReadiness } from "./session-types";
import { useLessonReadiness } from "./use-lesson-readiness";

function toLessonLimit(availability: HeldStart | null): LessonLimit | null {
  if (!availability) {
    return null;
  }

  const { availableAt, period, tier } = availability.limit;

  return period === "rolling30Days"
    ? { availableAt, period, status: "limitReached", tier }
    : { status: "limitReached", tier };
}

function getLimit({
  availability,
  refused,
}: {
  availability: HeldStart | null;
  refused: LessonNotWritten | null;
}): LessonLimit | null {
  return (refused?.status === "refused" ? refused.limit : null) ?? toLessonLimit(availability);
}

function getStopState({
  isReady,
  locked,
  shown,
}: {
  isReady: boolean;
  locked: boolean;
  shown: NextStopLesson;
}): NextStopState {
  if (locked) {
    return "locked";
  }

  if (isReady) {
    return "ready";
  }

  return shown === "failed" ? "failed" : "waiting";
}

/**
 * How the next stop stands: ready, waiting for its lesson, failed, or held by a cap, which the
 * screen read before any tap (`availability`) or a refused start says now.
 */
export function useNextStop({
  actions,
  availability,
  generationId,
  goalId,
  lesson,
  notWritten,
  stop,
}: {
  actions: {
    readLesson?: (lessonId: string) => Promise<LessonReadiness | null>;
    refresh: () => void;
  };
  availability: HeldStart | null;
  generationId: string | null;
  goalId: string;
  lesson: NextStopLesson;
  notWritten: LessonNotWritten | null;
  stop: Pick<NextStopView, "id" | "lessonId">;
}) {
  const { track } = useLearnAnalytics();

  const readiness = useLessonReadiness({
    actions,
    enabled: !notWritten,
    generationId,
    lesson,
    lessonId: stop.lessonId,
  });

  const shown = readiness.lesson;
  const refused: LessonNotWritten | null = readiness.setAside ? { status: "setAside" } : notWritten;
  const cap = getLimit({ availability, refused });
  const limit = useLiveLimit(cap);
  const isReady = (shown === "ready" || (shown === "notStarted" && cap !== null)) && !limit;
  const waitsForAccount = limit !== null && needsAccount(limit);
  const failed = shown === "failed" && !limit;
  const written = useWrittenWhileWaiting({ lesson: readiness.lesson, stopId: stop.id });
  const held = Boolean(refused) || Boolean(limit) || failed;
  const showsWait = !held && !isReady;

  useVisibleWait({ contentKind: "lesson", enabled: showsWait, goalId, surface: "nextStop", track });

  return {
    failed,
    isReady,
    limit,
    readiness,
    refused,
    shown,
    showsWait,
    // An account is a way on, not a lock: the lesson keeps its own mark while it waits for one.
    state: getStopState({
      isReady: isReady || waitsForAccount,
      locked: Boolean(limit) && !waitsForAccount,
      shown,
    }),
    written,
  };
}
