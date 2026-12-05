"use client";

import { type WarmUpDeck } from "@zoonk/core/library/warm-ups/warm-up-contract";
import { type LessonLimit } from "../_components/help-limit-notice";
import { type LessonNotWritten } from "../_components/lesson-not-written-notice";
import { type NextStopState } from "../_components/stops-line";
import { useVisibleWait } from "../generation/use-visible-wait";
import { useLearnAnalytics } from "../learn-context";
import { useReadyHold } from "../wait/use-ready-hold";
import { type NextStopActions, type NextStopLesson, type NextStopTap } from "./next-stop";
import { getDrawnLesson, useKeptDeck, useWrittenWhileWaiting } from "./next-stop-wait";
import { type DayStep, type NextStartAvailability } from "./session-types";
import { useLessonReadiness } from "./use-lesson-readiness";

function toLessonLimit(availability: NextStartAvailability | null): LessonLimit | null {
  if (availability?.status !== "limitReached") {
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
  availability: NextStartAvailability | null;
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
 * queue said with the result before it (`availability`) or a refused start says now.
 */
export function useNextStop({
  actions,
  availability,
  block,
  generationId,
  goalId,
  lesson,
  notWritten,
  tap,
  warmUp,
}: {
  actions: NextStopActions;
  availability: NextStartAvailability | null;
  block: DayStep;
  generationId: string | null;
  goalId: string;
  lesson: NextStopLesson;
  notWritten: LessonNotWritten | null;
  tap: NextStopTap | null;
  warmUp: WarmUpDeck | null;
}) {
  const { track } = useLearnAnalytics();

  const readiness = useLessonReadiness({
    actions,
    enabled: !notWritten,
    generationId,
    lesson,
    lessonId: block.kind === "learn" ? block.lessonId : null,
  });

  const shown = getDrawnLesson({ lesson: readiness.lesson, tap });
  const refused: LessonNotWritten | null = readiness.setAside ? { status: "setAside" } : notWritten;
  const limit = getLimit({ availability, refused });
  const isReady = shown === "ready" && !limit;
  const failed = shown === "failed" && !limit;
  const written = useWrittenWhileWaiting({ block, lesson: readiness.lesson });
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
    stop: getStopState({ isReady, locked: Boolean(limit), shown }),
    written,
  };
}
