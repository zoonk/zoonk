"use client";

import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { startTransition, useState } from "react";
import { type GenerationRun } from "../generation/generation-run";
import { useHeldMissions } from "../missions/mission-done-context";
import { type PlacementAnswer, type PlacementOutcome } from "../onboarding/onboarding-actions";
import { usePlacementQuestionPoll } from "../onboarding/steps/use-placement-question-poll";
import { isRunStopped } from "../onboarding/steps/wait-run";
import { type PlacementTestActions } from "./placement-test-actions";
import {
  type PlacementQuestionPhase,
  type PlacementTestPhase,
  answerOrRead,
  toFinishedPhase,
  toPlacementTestPhase,
} from "./placement-test-phase";
import { type TestPressed } from "./test-offer";
import { type TestAnalytics } from "./use-test-analytics";
import { useTestVisit } from "./use-test-visit";

const FAILED: PlacementOutcome = { status: "failed" };

/** Where the flow runs. In onboarding a test the learner asked for (`direct`) starts as it opens. */
export type PlacementTestHost =
  | {
      /** "First lesson": saves that the learner starts without a test; false when it didn't. */
      decline: () => Promise<boolean>;
      firstLessonTitle: string | null;
      mode: "direct" | "offer" | "resume";
      surface: "onboarding";
    }
  | { surface: "plan" };

/** A save that failed counts on the question it came from, where its retry is. */
function countFailure({
  current,
  from,
}: {
  current: PlacementTestPhase;
  from: PlacementQuestionPhase;
}): PlacementTestPhase {
  return current.kind === "question" && screenOf(current) === screenOf(from)
    ? { ...current, failures: current.failures + 1 }
    : current;
}

type OpenAttempt = { id: string };

/** What a press on the screen acts on, so one pressed before the visit's read goes through only on it. */
function screenOf(phase: PlacementTestPhase): string {
  if (phase.kind === "question") {
    return `question:${phase.attempt.id}:${phase.question.itemId}`;
  }

  if (phase.kind === "over") {
    return `over:${phase.attempt.id}`;
  }

  return phase.kind === "result" ? `result:${phase.attemptId}` : phase.kind;
}

function getFirstPhase({
  canStart,
  host,
  initial,
}: {
  canStart: boolean;
  host: PlacementTestHost;
  initial?: PlacementOutcome | null;
}): PlacementTestPhase {
  const { surface } = host;
  const first = initial ? toPlacementTestPhase({ canStart, outcome: initial, surface }) : null;
  const direct = surface === "onboarding" && host.mode === "direct";

  if (first && first.kind !== "over" && !(direct && first.kind === "offer")) {
    return first;
  }

  return { kind: surface === "onboarding" && host.mode === "offer" ? "offer" : "loading" };
}

/** A stale stop needs the sitting the server now has, never the result of a different attempt. */
async function finishTest({
  actions,
  answered,
  attempt,
  canStart,
  hold,
  surface,
}: {
  actions: PlacementTestActions;
  answered?: number;
  attempt: OpenAttempt;
  canStart: boolean;
  hold: ReturnType<typeof useHeldMissions>["hold"];
  surface: PlacementTestHost["surface"];
}): Promise<PlacementTestPhase | typeof LEFT | null> {
  const finished = await untilNavigation(actions.finish({ answered, attemptId: attempt.id }));

  if (finished === LEFT) {
    return LEFT;
  }

  if (finished.status === "failed") {
    return null;
  }

  if (finished.status === "stale") {
    const outcome = await untilNavigation(actions.get());

    return outcome === LEFT
      ? LEFT
      : toPlacementTestPhase({ asked: true, attemptId: attempt.id, canStart, outcome, surface });
  }

  hold(finished.onboardingMissions);
  return toFinishedPhase({ attemptId: attempt.id, finished });
}

export function usePlacementTest({
  actions,
  analytics,
  canStart,
  host,
  initial,
  onLeave,
  run: build,
}: {
  actions: PlacementTestActions;
  analytics: Pick<TestAnalytics, "markOpened" | "markStarted">;
  canStart: boolean;
  host: PlacementTestHost;
  initial?: PlacementOutcome | null;
  /** Leaves the test: onboarding goes on with setup, All stages is read again. False when it didn't. */
  onLeave: (attemptId?: string) => Promise<boolean>;
  /** The run building the course, in onboarding: a wait for it stops checking once it stops. */
  run: GenerationRun | null;
}) {
  const { surface } = host;
  const direct = host.surface === "onboarding" && host.mode === "direct";
  const { goOn, hold } = useHeldMissions();
  const [phase, setPhase] = useState(() => getFirstPhase({ canStart, host, initial }));
  const waiting = phase.kind === "waiting" ? phase : null;

  const close = async (attempt: OpenAttempt, answered?: number) => {
    const next = await finishTest({ actions, answered, attempt, canStart, hold, surface });

    if (next && next !== LEFT) {
      setPhase(next);
    }

    return next !== null;
  };

  /** A test that's over closes in the same save; if that fails, its screen holds the retry. */
  const show = async (
    outcome: PlacementOutcome,
    asked: boolean,
    attemptId?: string,
  ): Promise<boolean> => {
    const next = toPlacementTestPhase({ asked, attemptId, canStart, outcome, surface });

    if (next.kind !== "over") {
      startTransition(() => setPhase(next));
      return true;
    }

    const closed = await close(next.attempt).catch(() => false);

    if (!closed) {
      setPhase(next);
    }

    return closed;
  };

  const start = async () => {
    analytics.markStarted();
    const outcome = await untilNavigation(actions.start().catch(() => FAILED));

    if (outcome === LEFT) {
      return true;
    }

    return outcome.status !== "failed" && show(outcome, true);
  };

  const phaseOf = (outcome: PlacementOutcome) =>
    toPlacementTestPhase({ canStart, outcome, surface });

  const open = async (outcome?: PlacementOutcome | null) => {
    if (outcome && (!direct || phaseOf(outcome).kind !== "offer")) {
      await show(outcome, false);
      return;
    }

    if (!(await start().catch(() => false))) {
      setPhase({ kind: "loadFailed" });
    }
  };

  const { failed, isPending, pressed, reopen, run, save, setFailed } = useTestVisit({
    keeps: (outcome) => screenOf(phaseOf(outcome)) === screenOf(phase),
    markOpened: analytics.markOpened,
    onFirstOpen: initial || direct ? () => open(initial) : undefined,
    onRead: (outcome) => open(outcome ?? FAILED),
    read: actions.get,
    ready: phase.kind !== "loading",
  });

  const poll = usePlacementQuestionPoll<PlacementTestPhase>({
    onProgress: (wait, outcome) =>
      outcome.status === "generationFailed" || outcome.status === "unavailable"
        ? toPlacementTestPhase({ asked: true, outcome, surface })
        : wait,
    paused: Boolean(waiting?.retry) || isRunStopped(build),
    read: actions.get,
    setPhase,
    waiting,
  });

  const answer = (from: PlacementQuestionPhase) => (choice: PlacementAnswer, durationMs: number) =>
    run(async () => {
      const outcome = await answerOrRead({
        answer: actions.answer,
        input: {
          answer: choice,
          attemptId: from.attempt.id,
          durationMs,
          itemId: from.question.itemId,
        },
        read: actions.get,
      });

      if (outcome === LEFT) {
        return;
      }

      if (!outcome) {
        setPhase((current) => countFailure({ current, from }));
        return;
      }

      setFailed(!(await show(outcome, true, from.attempt.id).catch(() => false)));
    });

  return {
    answer,
    continueWait: () => {
      const arrived = waiting?.arrived;

      if (arrived) {
        save(null, () => show(arrived, true));
      }
    },
    failed,
    isPending,
    onDecline: () =>
      save("main", async () =>
        host.surface === "onboarding" && (await untilNavigation(host.decline())) === true
          ? onLeave()
          : false,
      ),
    onFinish: (attempt: OpenAttempt) => save("main", () => close(attempt)),
    onLeave: (button: Exclude<TestPressed, null>, attemptId?: string) =>
      save(button, () => goOn(() => onLeave(attemptId))),
    onOpenLesson: (lessonId: string, openLesson?: (lessonId: string) => Promise<boolean>) =>
      save("main", () => goOn(() => openLesson?.(lessonId) ?? onLeave())),
    onRetake: () => setPhase({ kind: "offer" }),
    onRetryWait: () => {
      if (!isPending && waiting?.retry) {
        save("main", start);
      }
    },
    onStart: () => save("main", start),
    phase,
    poll,
    pressed,
    questionsReady: Boolean(waiting?.arrived),
    reopen,
    stop: (from: PlacementQuestionPhase) =>
      run(async () => {
        if (!(await close(from.attempt, from.attempt.answered).catch(() => false))) {
          setPhase((current) => countFailure({ current, from }));
        }
      }),
  };
}
