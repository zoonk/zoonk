"use client";

import { received } from "@zoonk/learn/_components/help-limit-notice";
import { type Dispatch, useRef } from "react";
import { moveVisitorWork } from "./_utils/device-owner";
import { type LessonPlayerAction, type LessonPlayerState } from "./lesson-player-state";
import {
  type LessonPlayerAdapters,
  type LessonRunRefusal,
  type LessonViewer,
} from "./lesson-player-types";
import {
  type HeldAnswer,
  type HeldLesson,
  type ScreenQueue,
  type StartedRun,
  toRunAnswers,
  useHeldAnswers,
} from "./use-held-answers";
import { useLessonClock } from "./use-lesson-clock";
import { useLessonPlace } from "./use-lesson-place";

function toNotStarted(outcome: LessonRunRefusal | { reason: "failed" }): LessonPlayerAction {
  return outcome.reason === "failed"
    ? { type: "runFailed" }
    : { refusal: outcome, type: "runRefused" };
}

export function useLessonRun({
  adapters,
  dispatch,
  lesson,
  state,
  viewer: pageViewer,
}: {
  adapters: LessonPlayerAdapters;
  dispatch: Dispatch<LessonPlayerAction>;
  lesson: HeldLesson;
  state: LessonPlayerState;
  viewer: LessonViewer;
}) {
  const madeGuest = useRef<string | null>(null);
  const viewer = { ...pageViewer, madeGuest };
  const runRef = useRef<Promise<StartedRun | null> | null>(null);
  const beforeStartRef = useRef<(() => Promise<boolean>) | null>(null);
  const pendingRef = useRef(new Set<Promise<unknown>>());
  const disputesRef = useRef(new Set<Promise<unknown>>());
  const screensRef = useRef(new Map<string, ScreenQueue>());
  const heldRef = useRef(new Map<string, HeldAnswer>());
  const { closeClock, flushClock, resendClock, runClock } = useLessonClock(adapters);

  const { replayPlaces, startPlaces } = useLessonPlace({
    lesson,
    place: state.localPlace,
    update: adapters.updateLessonPlace,
    viewer,
    waits: state.placeWaits,
  });

  const startRun = async (input?: { runId: string }) => {
    const outcome = await adapters.startLesson(input, {
      onGuest: (guestId) => moveVisitorWork({ guestId, lessonId: lesson.id, viewer }),
    });

    if (outcome.reason === "started") {
      runClock(outcome);
    }

    return outcome.reason === "limitReached" ? received(outcome) : outcome;
  };

  const ensureRun = (): Promise<StartedRun | null> => {
    if (runRef.current) {
      return runRef.current;
    }

    dispatch({ type: "runStarting" });

    const recover = beforeStartRef.current;
    beforeStartRef.current = null;
    const places = replayPlaces();

    const starting =
      recover || places ? Promise.all([recover?.(), places]).then(() => startRun()) : startRun();

    const run = starting.then((outcome) => {
      if (outcome.reason === "opened") {
        return null;
      }

      if (outcome.reason === "started") {
        const place = startPlaces(outcome);

        dispatch({
          answers: outcome.answers,
          held: [...heldRef.current.values()].flatMap(({ check }) =>
            toRunAnswers({ check, lesson }),
          ),
          hyperdrive: outcome.hyperdrive,
          optionalStepIds: outcome.optionalStepIds,
          place,
          replay: outcome.replay,
          runId: outcome.runId,
          saved: outcome.saved,
          startedAt: outcome.startedAt,
          type: "runStarted",
        });

        return outcome;
      }

      runRef.current = null;

      dispatch(toNotStarted(outcome));
      return null;
    });

    runRef.current = run;
    return run;
  };

  const keepPending = <T>(request: Promise<T>): Promise<T> => {
    pendingRef.current.add(request);

    void request.then(
      () => pendingRef.current.delete(request),
      () => pendingRef.current.delete(request),
    );

    return request;
  };

  /** "I said it right" on its way, which the lesson's end waits for and every answer too. */
  const keepDispute = <T>(request: Promise<T>): Promise<T> => {
    disputesRef.current.add(request);

    void request.then(
      () => disputesRef.current.delete(request),
      () => disputesRef.current.delete(request),
    );

    return keepPending(request);
  };

  /** An answer counts the run's held takes, so a dispute still on its way reaches the server first. */
  const ensureRunForAnswer = async () => {
    await Promise.allSettled(disputesRef.current);
    return ensureRun();
  };

  const getQueue = (stepId: string): ScreenQueue => {
    const queue = screensRef.current.get(stepId) ?? { last: Promise.resolve(), sending: null };
    screensRef.current.set(stepId, queue);
    return queue;
  };

  const keepGrade = <T>({
    request,
    stepId,
  }: {
    request: Promise<T>;
    stepId: string;
  }): Promise<T> => {
    const queue = getQueue(stepId);
    queue.last = Promise.allSettled([queue.last, request]);
    return keepPending(request);
  };

  const { hold, reopen, resendKept, resendUnsaved } = useHeldAnswers({
    adapters,
    beforeStartRef,
    dispatch,
    ensureRun: ensureRunForAnswer,
    getQueue,
    heldRef,
    keepPending,
    lesson,
    resendClock,
    status: state.run.status,
    viewer,
  });

  const flushUnsaved = async (): Promise<boolean> => {
    await Promise.allSettled(pendingRef.current);
    const saved = await resendKept();
    // The run's study time counts up to its clock's latest change, so that lands first.
    await flushClock();
    return saved;
  };

  return {
    closeClock,
    ensureRun,
    ensureRunForAnswer,
    flushUnsaved,
    hold,
    keepDispute,
    keepGrade,
    reopen,
    replayPlaces,
    resendUnsaved,
    startRun,
    viewer,
  };
}
