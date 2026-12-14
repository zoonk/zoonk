"use client";

import { type WarmUpDeck } from "@zoonk/core/library/warm-ups/warm-up-contract";
import { type HeldStart } from "@zoonk/core/sessions/next-hold-contract";
import { type LessonLimit, useLiveLimit } from "../_components/help-limit-notice";
import { type LessonNotWritten } from "../_components/lesson-not-written-notice";
import { type NextStopState } from "../_components/stops-line";
import { useVisibleWait } from "../generation/use-visible-wait";
import { useLearnAnalytics } from "../learn-context";
import { useReadyHold } from "../wait/use-ready-hold";
import { type NextStopLesson, type NextStopView } from "./next-stop-screen";
import { useKeptDeck, useWrittenWhileWaiting } from "./next-stop-wait";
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
  warmUp,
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
  warmUp: WarmUpDeck | null;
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
  const failed = shown === "failed" && !limit;
  const written = useWrittenWhileWaiting({ lesson: readiness.lesson, stopId: stop.id });
  const kept = useKeptDeck(warmUp);
  const hold = useReadyHold(isReady);
  const held = Boolean(refused) || Boolean(limit) || failed;
  // A learner who played keeps the finished wait and their card; anyone else sees Start alone.
  const showsWait = !held && (!isReady || (written && hold.status !== "go"));

  useVisibleWait({ contentKind: "lesson", enabled: showsWait, goalId, surface: "nextStop", track });

  return {
    // A failed run has nothing to wait for, so it offers Try again and no quiz.
    deck: hold.status === "go" || failed || limit ? null : kept,
    failed,
    hold,
    isReady,
    limit,
    readiness,
    refused,
    shown,
    showsWait,
    state: getStopState({ isReady, locked: Boolean(limit), shown }),
    written,
  };
}
