"use client";

import { gradeStepAnswer } from "@zoonk/core/lesson-player/grade-step-answer";
import { MS_PER_WEEK } from "@zoonk/utils/date";
import { type Dispatch, type RefObject, useEffect, useEffectEvent } from "react";
import { getDeviceOwner, getDeviceOwners, isViewersRun } from "./_utils/device-owner";
import { fromLocalGrade } from "./_utils/lesson-results";
import {
  type UnsentAnswer,
  dropUnsentAnswer,
  keepUnsentAnswer,
  readUnsentAnswers,
} from "./_utils/unsent-answers";
import { type LessonPlayerAction, type LessonPlayerState } from "./lesson-player-state";
import {
  type LessonPlayerAdapters,
  type LessonPlayerLesson,
  type LessonRunAnswers,
  type LessonViewer,
} from "./lesson-player-types";
import { usePageLifecycle } from "./use-page-lifecycle";

export type StartedRun = { learnerId: string; runId: string };

type HeldCheck = Omit<UnsentAnswer, "runId">;

/** `owner`: whose entry on the device it is. `runId` is null until the lesson's start gives one. */
export type HeldAnswer = {
  check: HeldCheck;
  fromDevice: boolean;
  owner: string;
  runId: string | null;
};

/** `sending`: the screen's held answers going out, oldest first, which every trigger joins. */
export type ScreenQueue = { last: Promise<unknown>; sending: Promise<boolean> | null };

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

/**
 * An answer kept without a run can come back to a lesson written again since, and nothing on the
 * server says which version it was given on. It still counts on a screen that's still there and
 * grades it as the learner saw it graded.
 */
function stillCounts({ check, lesson }: { check: HeldCheck; lesson: HeldLesson }): boolean {
  const [shown] = toRunAnswers({ check, lesson });

  return (
    shown?.answer !== undefined &&
    shown.answer !== null &&
    shown.result.isCorrect === check.isCorrect &&
    Date.now() - Date.parse(check.answeredAt) < MS_PER_WEEK
  );
}

function holdDeviceAnswers({
  held,
  lesson,
  viewer,
}: {
  held: Map<string, HeldAnswer>;
  lesson: HeldLesson;
  viewer: LessonViewer;
}) {
  const owners = getDeviceOwners(viewer);
  const guests = new Map(viewer.guestRuns?.map(({ guestId, runId }) => [runId, guestId]));

  const kept = [...new Set([...owners, ...guests.values()])]
    .flatMap((owner) =>
      readUnsentAnswers({ learnerId: owner, lessonId: lesson.id })
        .filter(({ runId }) => owners.includes(owner) || !runId || guests.get(runId) === owner)
        .map(({ runId, ...check }) => ({ check, owner, runId })),
    )
    .filter(({ check, owner, runId }) => {
      const counts = runId !== null || stillCounts({ check, lesson });

      if (!counts) {
        dropUnsentAnswer({ attemptId: check.attemptId, learnerId: owner, lessonId: lesson.id });
      }

      return counts;
    })
    .toSorted((a, b) => Date.parse(a.check.answeredAt) - Date.parse(b.check.answeredAt));

  for (const { check, owner, runId } of kept) {
    if (!held.has(check.attemptId)) {
      held.set(check.attemptId, { check, fromDevice: true, owner, runId });
    }
  }

  return kept;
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
  status,
  viewer,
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
  status: LessonPlayerState["run"]["status"];
  viewer: LessonViewer;
}) {
  const lessonId = lesson.id;

  /** Gives an answer kept without a run the one the lesson's start gave. */
  const keepInRun = async ({ check, owner }: HeldAnswer): Promise<HeldAnswer | null> => {
    const { attemptId } = check;
    const run = await ensureRun().catch(() => null);
    const held = heldRef.current.get(attemptId);

    if (!run || !held || held.runId) {
      return held?.runId ? held : null;
    }

    if (!isViewersRun(viewer, run)) {
      heldRef.current.delete(attemptId);
      return null;
    }

    const inRun = { ...held, owner: run.learnerId, runId: run.runId };
    const answer = { ...check, runId: run.runId };
    heldRef.current.set(attemptId, inRun);
    keepUnsentAnswer({ answer, learnerId: run.learnerId, lessonId });

    if (owner !== run.learnerId) {
      dropUnsentAnswer({ attemptId, learnerId: owner, lessonId });
    }

    return inRun;
  };

  const send = async (next: HeldAnswer): Promise<boolean> => {
    const { answer, attemptId, durationMs, stepId, usedHelp } = next.check;
    const held = next.runId ? next : await keepInRun(next);

    // It was given on another learner's page, so it stays theirs.
    if (!heldRef.current.has(attemptId)) {
      return true;
    }

    const outcome = held?.runId
      ? await adapters
          .checkStep({ answer, attemptId, durationMs, runId: held.runId, stepId, usedHelp })
          .catch(() => null)
      : null;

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

    if (!held || (outcome?.status !== "checked" && outcome?.status !== "refused")) {
      dispatch({ type: "saveFailed" });
      return false;
    }

    heldRef.current.delete(attemptId);
    dropUnsentAnswer({ attemptId, learnerId: held.owner, lessonId });

    if (heldRef.current.size === 0) {
      dispatch({ type: "allSaved" });
    }

    return true;
  };

  const resendScreen = (stepId: string, restoredOnly: boolean): Promise<boolean> => {
    const queue = getQueue(stepId);

    // Stops at the first answer that doesn't get through, so a miss never lands after its retry.
    const sendInOrder = async (): Promise<boolean> => {
      const first = findNext(heldRef.current, stepId);
      const next = restoredOnly && !(first?.fromDevice && first.runId) ? undefined : first;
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
  };

  const resendUnsaved = async (restoredOnly = false): Promise<boolean> => {
    resendClock();
    const stepIds = new Set([...heldRef.current.values()].map((held) => held.check.stepId));

    const sent = await Promise.all(
      [...stepIds].map((stepId) => resendScreen(stepId, restoredOnly)),
    );

    return sent.every(Boolean);
  };

  const hold = (check: HeldCheck) => {
    const owner = getDeviceOwner(viewer);
    const held = { check, fromDevice: false, owner, runId: null };
    heldRef.current.set(check.attemptId, held);
    keepUnsentAnswer({ answer: { ...check, runId: null }, learnerId: owner, lessonId });
    void keepInRun(held);

    void resendScreen(check.stepId, false).then((saved) => {
      if (saved) {
        void resendUnsaved();
      }
    });
  };

  /** Holds the answers the device kept for this learner; those with a run go out before the next starts. */
  const reopen = (): LessonRunAnswers => {
    const kept = holdDeviceAnswers({ held: heldRef.current, lesson, viewer });

    if (kept.length > 0) {
      beforeStartRef.current = () => resendUnsaved(true);
    }

    return kept.flatMap(({ check }) => toRunAnswers({ check, lesson }));
  };

  const sendInStartedRun = useEffectEvent(() => {
    const waiting = [...heldRef.current.values()].filter((held) => !held.runId);
    waiting.forEach((held) => void keepInRun(held));
    void (waiting.length > 0 && resendUnsaved());
  });

  useEffect(() => {
    if (status === "started") {
      sendInStartedRun();
    }
  }, [status]);

  /** Before the run ends, so the server never turns away an answer another tab still holds. */
  const resendKept = async (): Promise<boolean> => {
    const run = await ensureRun().catch(() => null);

    if (run) {
      holdDeviceAnswers({ held: heldRef.current, lesson, viewer: { learnerId: run.learnerId } });
    }

    return resendUnsaved();
  };

  usePageLifecycle({
    onBack: () => {
      if (!beforeStartRef.current) {
        void resendUnsaved();
      }
    },
  });

  return { hold, reopen, resendKept, resendUnsaved };
}
