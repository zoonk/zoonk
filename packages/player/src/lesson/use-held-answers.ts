"use client";

import { gradeStepAnswer } from "@zoonk/core/lesson-player/grade-step-answer";
import { type Dispatch, type RefObject, useCallback } from "react";
import { fromLocalGrade } from "./_utils/lesson-results";
import {
  type UnsentAnswer,
  dropUnsentAnswer,
  keepUnsentAnswer,
  readUnsentAnswers,
} from "./_utils/unsent-answers";
import { type LessonPlayerAction } from "./lesson-player-state";
import {
  type LessonPlayerAdapters,
  type LessonPlayerLesson,
  type LessonRunAnswers,
} from "./lesson-player-types";
import { usePageLifecycle } from "./use-page-lifecycle";

export type StartedRun = { learnerId: string; runId: string };

type HeldCheck = Omit<UnsentAnswer, "runId">;

/** Until the run exists, an answer has no run to be saved in, so it isn't on the device yet. */
export type HeldAnswer = { check: HeldCheck; fromDevice: boolean; run: StartedRun | null };

/** `sending`: the screen's held answers going out, oldest first, which every trigger joins. */
export type ScreenQueue = { last: Promise<unknown>; sending: Promise<boolean> | null };

type GuestRun = { guestId: string; runId: string };

function holdDeviceAnswers({
  guestRuns,
  held,
  learnerId,
  lessonId,
}: {
  guestRuns: GuestRun[];
  held: Map<string, HeldAnswer>;
  learnerId: string;
  lessonId: string;
}) {
  const owners = new Map(guestRuns.map(({ guestId, runId }) => [runId, guestId]));

  const kept = [learnerId, ...new Set(owners.values())]
    .flatMap((id) =>
      readUnsentAnswers({ learnerId: id, lessonId })
        .filter((entry) => id === learnerId || owners.get(entry.runId) === id)
        .map((entry) => ({ entry, id })),
    )
    .toSorted((a, b) => Date.parse(a.entry.answeredAt) - Date.parse(b.entry.answeredAt));

  for (const {
    entry: { runId, ...check },
    id,
  } of kept) {
    if (!held.has(check.attemptId)) {
      held.set(check.attemptId, { check, fromDevice: true, run: { learnerId: id, runId } });
    }
  }

  return kept.map(({ entry }) => entry);
}

export type HeldLesson = Pick<LessonPlayerLesson, "id" | "language" | "steps">;

export function toRunAnswers({
  check,
  lesson,
}: {
  check: HeldCheck;
  lesson: HeldLesson;
}): LessonRunAnswers {
  const { answer, answeredAt, isCorrect, stepId } = check;
  const step = lesson.steps.find((item) => item.id === stepId);

  // Replay an earlier order for a lost reply, but only the server can count it as saved.
  if (
    step?.kind === "activity" &&
    step.content.template === "timeline" &&
    answer.kind === "activity" &&
    answer.answer.kind === "order"
  ) {
    return [];
  }

  const graded = step ? gradeStepAnswer({ answer, language: lesson.language, step }) : null;

  return [
    {
      answer: graded ? answer : null,
      answeredAt,
      isCorrect,
      result: fromLocalGrade(
        graded ?? {
          answerText: null,
          correctAnswer: null,
          expected: null,
          feedback: null,
          isCorrect,
        },
      ),
      stepId,
    },
  ];
}

function byAnsweredAt(first: HeldAnswer, second: HeldAnswer): number {
  return Date.parse(first.check.answeredAt) - Date.parse(second.check.answeredAt);
}

/** This tab's answers keep their order: a clock set back could put a retry before its miss. */
function findNext(held: Map<string, HeldAnswer>, stepId: string): HeldAnswer | undefined {
  const screen = [...held.values()].filter((answer) => answer.check.stepId === stepId);
  const own = screen.find((answer) => !answer.fromDevice);
  const [kept] = screen.filter((answer) => answer.fromDevice).toSorted(byAnsweredAt);
  return kept && (!own || byAnsweredAt(kept, own) < 0) ? kept : own;
}

/**
 * Answers graded on the device whose save hasn't been confirmed: kept on the device until the
 * server checks or refuses them, and sent again, a screen's oldest first, on each trigger, which
 * also sends again a lesson clock change that didn't get through.
 */
export function useHeldAnswers({
  adapters,
  dispatch,
  ensureRun,
  getQueue,
  heldRef,
  keepPending,
  lesson,
  resendClock,
  beforeStartRef,
}: {
  adapters: LessonPlayerAdapters;
  dispatch: Dispatch<LessonPlayerAction>;
  ensureRun: () => Promise<StartedRun | null>;
  getQueue: (stepId: string) => ScreenQueue;
  heldRef: RefObject<Map<string, HeldAnswer>>;
  keepPending: <T>(request: Promise<T>) => Promise<T>;
  lesson: HeldLesson;
  resendClock: () => void;
  beforeStartRef: RefObject<(() => Promise<boolean>) | null>;
}) {
  const lessonId = lesson.id;

  const keepInRun = useCallback(
    async (check: HeldCheck): Promise<StartedRun | null> => {
      const run = await ensureRun().catch(() => null);

      if (run && heldRef.current.has(check.attemptId)) {
        heldRef.current.set(check.attemptId, { check, fromDevice: false, run });
        const answer = { ...check, runId: run.runId };
        keepUnsentAnswer({ answer, learnerId: run.learnerId, lessonId });
      }

      return run;
    },
    [ensureRun, heldRef, lessonId],
  );

  const send = useCallback(
    async (held: HeldAnswer): Promise<boolean> => {
      const { answer, attemptId, durationMs, stepId, usedHelp } = held.check;
      const run = held.run ?? (await keepInRun(held.check));

      const outcome =
        run &&
        (await adapters
          .checkStep({ answer, attemptId, durationMs, runId: run.runId, stepId, usedHelp })
          .catch(() => null));

      if (outcome?.status === "checked" || outcome?.status === "refused") {
        const savedMistake = outcome.status === "checked" && outcome.result.savedMistake;

        dispatch({
          attemptId,
          refused: outcome.status === "refused",
          savedMistake,
          stepId,
          type: "checkConfirmed",
        });
      }

      if (!run || (outcome?.status !== "checked" && outcome?.status !== "refused")) {
        dispatch({ type: "saveFailed" });
        return false;
      }

      heldRef.current.delete(attemptId);
      dropUnsentAnswer({ attemptId, learnerId: run.learnerId, lessonId });

      if (heldRef.current.size === 0) {
        dispatch({ type: "allSaved" });
      }

      return true;
    },
    [adapters, dispatch, heldRef, keepInRun, lessonId],
  );

  const resendScreen = useCallback(
    (stepId: string, restoredOnly: boolean): Promise<boolean> => {
      const queue = getQueue(stepId);

      // Stops at the first answer that doesn't get through, so a miss never lands after its retry.
      const sendInOrder = async (): Promise<boolean> => {
        const first = findNext(heldRef.current, stepId);
        const next = restoredOnly && !first?.fromDevice ? undefined : first;
        const saved = next ? await send(next) : true;

        if (next && saved) {
          return sendInOrder();
        }

        // In the same step as the last look at what's held, so an answer held later starts a new send.
        queue.sending = null;
        return saved;
      };

      if (!queue.sending) {
        queue.sending = keepPending(queue.last.then(sendInOrder));
        queue.last = queue.sending;
      }

      return queue.sending;
    },
    [getQueue, heldRef, keepPending, send],
  );

  const resendUnsaved = useCallback(
    async (restoredOnly = false): Promise<boolean> => {
      resendClock();
      const stepIds = new Set([...heldRef.current.values()].map((held) => held.check.stepId));

      const sent = await Promise.all(
        [...stepIds].map((stepId) => resendScreen(stepId, restoredOnly)),
      );

      return sent.every(Boolean);
    },
    [heldRef, resendClock, resendScreen],
  );

  const hold = useCallback(
    (check: HeldCheck) => {
      heldRef.current.set(check.attemptId, { check, fromDevice: false, run: null });
      void keepInRun(check);

      void resendScreen(check.stepId, false).then((saved) => {
        if (saved) {
          void resendUnsaved();
        }
      });
    },
    [heldRef, keepInRun, resendScreen, resendUnsaved],
  );

  const holdKept = useCallback(
    (learnerId: string, guestRuns: GuestRun[] = []) =>
      holdDeviceAnswers({ guestRuns, held: heldRef.current, learnerId, lessonId }),
    [heldRef, lessonId],
  );

  /** Holds the answers the device kept for this learner and sends them before the run starts. */
  const reopen = useCallback(
    (learnerId: string, guestRuns: GuestRun[] = []): LessonRunAnswers => {
      const kept = holdKept(learnerId, guestRuns);

      if (kept.length > 0) {
        beforeStartRef.current = () => resendUnsaved(true);
      }

      return kept.flatMap((check) => toRunAnswers({ check, lesson }));
    },
    [beforeStartRef, holdKept, lesson, resendUnsaved],
  );

  /** Before the run ends, so the server never turns away an answer another tab still holds. */
  const resendKept = useCallback(async (): Promise<boolean> => {
    const run = await ensureRun().catch(() => null);

    if (run) {
      holdKept(run.learnerId);
    }

    return resendUnsaved();
  }, [ensureRun, holdKept, resendUnsaved]);

  usePageLifecycle({
    onBack: () => {
      if (!beforeStartRef.current) {
        void resendUnsaved();
      }
    },
  });

  return { hold, reopen, resendKept, resendUnsaved };
}
