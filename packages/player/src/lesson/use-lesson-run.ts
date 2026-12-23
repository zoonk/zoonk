"use client";

import { received } from "@zoonk/learn/_components/help-limit-notice";
import { type Dispatch, useCallback, useRef } from "react";
import { type LessonPlayerAction, type LessonPlayerState } from "./lesson-player-state";
import { type LessonPlayerAdapters } from "./lesson-player-types";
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

export function useLessonRun({
  adapters,
  dispatch,
  lesson,
  learnerId,
  state,
}: {
  adapters: LessonPlayerAdapters;
  dispatch: Dispatch<LessonPlayerAction>;
  lesson: HeldLesson;
  learnerId: string | null;
  state: LessonPlayerState;
}) {
  const runRef = useRef<Promise<StartedRun | null> | null>(null);
  const beforeStartRef = useRef<(() => Promise<boolean>) | null>(null);
  const pendingRef = useRef(new Set<Promise<unknown>>());
  const disputesRef = useRef(new Set<Promise<unknown>>());
  const screensRef = useRef(new Map<string, ScreenQueue>());
  const heldRef = useRef(new Map<string, HeldAnswer>());
  const { closeClock, flushClock, resendClock, runClock } = useLessonClock(adapters);

  const replayPlaces = useLessonPlace({
    learnerId,
    lessonId: lesson.id,
    place: state.localPlace,
    runRef,
    status: state.run.status,
    update: adapters.updateLessonPlace,
    waits: state.placeWaits,
  });

  const startRun = useCallback(
    async (input?: { runId: string }) => {
      const outcome = await adapters.startLesson(input);

      if (outcome.reason === "started") {
        runClock(outcome);
      }

      return outcome.reason === "limitReached" ? received(outcome) : outcome;
    },
    [adapters, runClock],
  );

  const ensureRun = useCallback((): Promise<StartedRun | null> => {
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
        dispatch({
          answers: outcome.answers,
          held: [...heldRef.current.values()].flatMap(({ check }) =>
            toRunAnswers({ check, lesson }),
          ),
          hyperdrive: outcome.hyperdrive,
          optionalStepIds: outcome.optionalStepIds,
          place: outcome.place,
          replay: outcome.replay,
          runId: outcome.runId,
          saved: outcome.saved,
          startedAt: outcome.startedAt,
          type: "runStarted",
        });

        return { learnerId: outcome.learnerId, runId: outcome.runId };
      }

      runRef.current = null;
      dispatch({ refusal: outcome, type: "runRefused" });
      return null;
    });

    runRef.current = run;
    return run;
  }, [dispatch, lesson, replayPlaces, startRun]);

  const keepPending = useCallback(<T>(request: Promise<T>): Promise<T> => {
    pendingRef.current.add(request);

    void request.then(
      () => pendingRef.current.delete(request),
      () => pendingRef.current.delete(request),
    );

    return request;
  }, []);

  /** "I said it right" on its way, which the lesson's end waits for and every answer too. */
  const keepDispute = useCallback(
    <T>(request: Promise<T>): Promise<T> => {
      disputesRef.current.add(request);

      void request.then(
        () => disputesRef.current.delete(request),
        () => disputesRef.current.delete(request),
      );

      return keepPending(request);
    },
    [keepPending],
  );

  /** An answer counts the run's held takes, so a dispute still on its way reaches the server first. */
  const ensureRunForAnswer = useCallback(async () => {
    await Promise.allSettled(disputesRef.current);
    return ensureRun();
  }, [ensureRun]);

  const getQueue = useCallback((stepId: string): ScreenQueue => {
    const queue = screensRef.current.get(stepId) ?? { last: Promise.resolve(), sending: null };
    screensRef.current.set(stepId, queue);
    return queue;
  }, []);

  const keepGrade = useCallback(
    <T>({ request, stepId }: { request: Promise<T>; stepId: string }): Promise<T> => {
      const queue = getQueue(stepId);
      queue.last = Promise.allSettled([queue.last, request]);
      return keepPending(request);
    },
    [getQueue, keepPending],
  );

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
  });

  const flushUnsaved = useCallback(async (): Promise<boolean> => {
    await Promise.allSettled(pendingRef.current);
    const saved = await resendKept();
    // The run's study time counts up to its clock's latest change, so that lands first.
    await flushClock();
    return saved;
  }, [flushClock, resendKept]);

  return {
    closeClock,
    ensureRun,
    ensureRunForAnswer,
    flushUnsaved,
    hold,
    keepDispute,
    keepGrade,
    keepPending,
    reopen,
    replayPlaces,
    resendUnsaved,
    startRun,
  };
}
