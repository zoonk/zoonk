"use client";

import {
  type FocusTestLengthOffer,
  type FocusTestSitting,
} from "@zoonk/core/learner/placement/focus-test-contract";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { startTransition, useState } from "react";
import { type GenerationRun } from "../generation/generation-run";
import { useHeldMissions } from "../missions/mission-done-context";
import { type PlacementAnswer, type PlacementOutcome } from "../onboarding/onboarding-actions";
import { usePlacementQuestionPoll } from "../onboarding/steps/use-placement-question-poll";
import { isRunStopped } from "../onboarding/steps/wait-run";
import { answerOrRead } from "../placement-test/placement-test-phase";
import { type TestPressed } from "../placement-test/test-offer";
import { type TestAnalytics } from "../placement-test/use-test-analytics";
import { useTestVisit } from "../placement-test/use-test-visit";
import { dropSubmission, keepSubmission } from "./focus-submission";
import { type FocusTestActions } from "./focus-test-actions";
import { type FocusTestPhase, type QuestionPhase, toFocusTestPhase } from "./focus-test-phase";

type SaveResult = boolean | typeof LEFT;

const FAILED: PlacementOutcome = { status: "failed" };

/** A save that failed counts on the question it came from, where its retry is. */
function countFailure({
  current,
  from,
}: {
  current: FocusTestPhase;
  from: QuestionPhase;
}): FocusTestPhase {
  return current.kind === "question" && screenOf(current) === screenOf(from)
    ? { ...current, failures: current.failures + 1 }
    : current;
}

/** What a press on the screen acts on, so one pressed before the visit's read goes through only on it. */
function screenOf(phase: FocusTestPhase): string {
  if (phase.kind === "ended" || phase.kind === "waiting") {
    return `${phase.kind}:${phase.sitting?.id}`;
  }

  return phase.kind === "question"
    ? `question:${phase.sitting.id}:${phase.question.itemId}`
    : phase.kind;
}

function getFirstPhase({
  asked,
  initial,
}: {
  asked: boolean;
  initial?: PlacementOutcome | null;
}): FocusTestPhase {
  const first = initial ? toFocusTestPhase({ opening: true, outcome: initial }) : null;

  if (first && !(first.kind === "invitation" && asked)) {
    return first;
  }

  return { kind: "loading" };
}

async function finishFocusTest({
  actions,
  hold,
  sitting,
}: {
  actions: FocusTestActions;
  hold: ReturnType<typeof useHeldMissions>["hold"];
  sitting?: FocusTestSitting;
}): Promise<FocusTestPhase | "leave" | typeof LEFT | null> {
  const finished = await untilNavigation(
    actions.finish({ answered: sitting?.answered ?? 0, attemptId: sitting?.id }).catch(() => null),
  );

  if (finished === LEFT) {
    return LEFT;
  }

  if (finished) {
    hold(finished.onboardingMissions);

    return finished.focusTest?.checkpoint
      ? { focusTest: finished.focusTest, kind: "checkpoint" }
      : "leave";
  }

  const now = await untilNavigation(actions.get().catch(() => FAILED));

  if (now === LEFT) {
    return LEFT;
  }

  if (now.status === "failed") {
    return null;
  }

  const current = toFocusTestPhase({ opening: true, outcome: now });
  const open = "sitting" in current ? current.sitting : null;
  return open?.id === sitting?.id && open?.answered === sitting?.answered ? null : current;
}

function submitAnswer(
  actions: FocusTestActions,
  from: QuestionPhase,
  choice: PlacementAnswer,
  durationMs: number,
) {
  keepSubmission(from, { answer: choice, durationMs });

  return answerOrRead({
    answer: actions.answer,
    input: { answer: choice, attemptId: from.sitting.id, durationMs, itemId: from.question.itemId },
    read: actions.get,
  });
}

export function useFocusTest({
  actions,
  analytics,
  asked,
  initial,
  onDone,
  run: build,
}: {
  actions: FocusTestActions;
  analytics: Pick<TestAnalytics, "markOpened" | "markStarted">;
  /** The learner asked for the test on the screen that led here, so it starts as it opens. */
  asked: boolean;
  initial?: PlacementOutcome | null;
  onDone: () => Promise<boolean>;
  run: GenerationRun | null;
}) {
  const [phase, setPhase] = useState(() => getFirstPhase({ asked, initial }));
  const waiting = phase.kind === "waiting" ? phase : null;
  const earned = useHeldMissions();
  const leave = () => earned.goOn(onDone);
  const arrived = waiting?.arrived;

  const poll = usePlacementQuestionPoll<FocusTestPhase>({
    onProgress: (wait, outcome) =>
      outcome.status === "unavailable"
        ? { kind: "unavailable" }
        : { ...wait, buildFailed: outcome.status === "generationFailed" },
    paused: Boolean(waiting?.startFailed) || isRunStopped(build),
    read: actions.get,
    setPhase,
    waiting,
  });

  /** Closing applies the answers; a test that still has none is only skipped, and the host moves on. */
  const close = async (sitting?: FocusTestSitting): Promise<SaveResult> => {
    const next = await finishFocusTest({ actions, hold: earned.hold, sitting });

    if (next === LEFT || next === null) {
      return next ?? false;
    }

    if (next === "leave") {
      return leave();
    }

    startTransition(() => setPhase(next));
    return true;
  };

  /** A sitting that's over closes in the same save; if that fails, its screen holds the retry. */
  const show = async (outcome: PlacementOutcome, fromId?: string): Promise<SaveResult> => {
    const next = toFocusTestPhase({ opening: false, outcome });

    if (next.kind !== "ended" || (fromId && next.sitting.id !== fromId)) {
      startTransition(() => setPhase(next));
      return true;
    }

    const closed = await close(next.sitting);

    if (!closed) {
      setPhase(next);
    }

    return closed;
  };

  const start = async (length?: FocusTestLengthOffer["length"]): Promise<SaveResult> => {
    analytics.markStarted();
    const outcome = await untilNavigation(actions.start(length).catch(() => FAILED));

    if (outcome === LEFT) {
      return LEFT;
    }

    return outcome.status !== "failed" && show(outcome);
  };

  const open = async (outcome: PlacementOutcome) => {
    const next = toFocusTestPhase({ opening: true, outcome });

    if (next.kind === "invitation" && asked) {
      if (!(await start())) {
        setPhase({ kind: "loadFailed" });
      }

      return;
    }

    setPhase(next);
  };

  const { failed, isPending, pressed, reopen, run, save, setFailed } = useTestVisit({
    keeps: (outcome) => screenOf(toFocusTestPhase({ opening: true, outcome })) === screenOf(phase),
    markOpened: analytics.markOpened,
    onFirstOpen: initial ? () => open(initial) : undefined,
    onRead: (outcome) => open(outcome ?? FAILED),
    read: actions.get,
    ready: phase.kind !== "loading",
  });

  const answer = (from: QuestionPhase) => (choice: PlacementAnswer, durationMs: number) =>
    run(async () => {
      const outcome = await submitAnswer(actions, from, choice, durationMs);

      if (outcome === LEFT) {
        return;
      }

      if (!outcome) {
        setPhase((current) => countFailure({ current, from }));
        return;
      }

      dropSubmission(from);

      if (!(await show(outcome, from.sitting.id).catch(() => false))) {
        setFailed(true);
      }
    });

  const stop = (from: QuestionPhase) =>
    run(async () => {
      keepSubmission(from, { stop: from.sitting.answered });

      const closed = await close(from.sitting).catch(() => false);

      if (closed === true) {
        dropSubmission(from);
      } else if (closed === false) {
        setPhase((current) => countFailure({ current, from }));
      }
    });

  return {
    answer,
    buildFailed: Boolean(waiting?.buildFailed && !arrived),
    continueWait: () => {
      if (!arrived) {
        return;
      }

      const offered = toFocusTestPhase({ opening: false, outcome: arrived }).kind === "invitation";

      if (!asked || !offered) {
        save(null, () => show(arrived));
        return;
      }

      // Questions for a test the learner asked for before it could open: their start opens it now,
      // and one that doesn't go through waits for "Try again".
      run(async () => {
        if (!(await start())) {
          setPhase((current) =>
            current === waiting
              ? { answered: waiting.answered, kind: "waiting", startFailed: true }
              : current,
          );
        }
      });
    },
    failed,
    isPending,
    onContinueTest: () => save("other", () => start("wholeCourse")),
    onDone: () => save("main", leave),
    onFinish: () => phase.kind === "ended" && save("main", () => close(phase.sitting)),
    /** A learner who never started has nothing to close on a plan that's already theirs. */
    onLeave: ({ button, closes }: { button: Exclude<TestPressed, null>; closes: boolean }) =>
      save(button, () => (closes ? close(waiting?.sitting) : leave())),
    onRetryWait: () => {
      if (!isPending) {
        save("main", () => start());
      }
    },
    onStart: (length: FocusTestLengthOffer["length"]) => save("main", () => start(length)),
    phase,
    poll,
    pressed,
    questionsReady: Boolean(arrived),
    reopen,
    stop,
  };
}
