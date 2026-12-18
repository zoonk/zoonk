"use client";

import {
  type LanguageLevelTestView,
  type LevelTestAnswerInput,
  type LevelTestResult,
} from "@zoonk/core/language/level-test/level-test-contract";
import { type OnboardingMissionsView } from "@zoonk/core/onboarding-missions/onboarding-missions-contract";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { startTransition, useState } from "react";
import { usePoll } from "../../_utils/use-poll";
import { useHeldMissions } from "../../missions/mission-done-context";
import { type TestPressed } from "../../placement-test/test-offer";
import { type TestAnalytics } from "../../placement-test/use-test-analytics";
import { useTestVisit } from "../../placement-test/use-test-visit";
import {
  type BankWait,
  INITIAL_BANK_WAIT,
  askedBankWait,
  isBankStopped,
  toBankRun,
  updateBankWait,
} from "./level-test-bank";
import {
  type LevelTestPhase,
  type ReadyLevelTest,
  sendLevelAnswer,
  toOpenedLevelTestPhase,
} from "./level-test-phase";

const POLL_MS = 3000;

export type LanguagePlanTestActions = {
  answer: (input: LevelTestAnswerInput) => Promise<LanguageLevelTestView | null>;
  /** Null when it wasn't saved. */
  finish: (attemptId: string) => Promise<{
    nextTestOutLevel: string | null;
    /** The onboarding missions after it, naming those the level test finished. */
    onboardingMissions?: OnboardingMissionsView | null;
    result: LevelTestResult | null;
  } | null>;
  /** Read-only: the test as it stands, an open attempt included. */
  get: () => Promise<LanguageLevelTestView | null>;
  /** Only from the learner's tap, never when the screen opens; false when it couldn't start. */
  prepare: () => Promise<boolean>;
  /** Opens a test, or answers with the one already open. */
  start: () => Promise<LanguageLevelTestView | null>;
  undo: (changeId: string) => Promise<boolean>;
};

/** Where the flow runs. In onboarding a test the learner asked for (`direct`) starts as it opens. */
export type LevelTestHost =
  | { mode: "direct" | "offer" | "resume"; surface: "onboarding" }
  | { surface: "plan" };

type TestPhase = Extract<LevelTestPhase, { kind: "test" }>;

/** A save that failed counts on the question on screen, where its retry is. */
function countQuestionFailure(phase: LevelTestPhase): LevelTestPhase {
  return phase.kind === "test" ? { ...phase, failures: phase.failures + 1 } : phase;
}

/** What a press on the screen acts on, so one pressed before the visit's read goes through only on it. */
function screenOf(phase: LevelTestPhase): string {
  if (phase.kind === "result") {
    return `result:${phase.result?.attemptId}`;
  }

  return "attemptId" in phase ? `${phase.kind}:${phase.attemptId}` : phase.kind;
}

function getFirstPhase({
  asked,
  initial,
  surface,
}: {
  asked: boolean;
  initial?: LanguageLevelTestView | null;
  surface: LevelTestHost["surface"];
}): LevelTestPhase {
  const first = initial ? toOpenedLevelTestPhase({ surface, view: initial }) : null;

  if (first && first.kind !== "finish" && !(first.kind === "offer" && asked)) {
    return first;
  }

  return { kind: "loading" };
}

export function useLanguagePlanTest({
  actions,
  analytics,
  host,
  initial,
  onLeave,
  onStartTestOut,
}: {
  actions: LanguagePlanTestActions;
  analytics: Pick<TestAnalytics, "markOpened" | "markStarted">;
  host: LevelTestHost;
  initial?: LanguageLevelTestView | null;
  /** Leaves the test: onboarding goes on with setup, the Plan is read again. False when it didn't. */
  onLeave: () => Promise<boolean>;
  /** Opens a level's test-out on its own screen; false when it couldn't start. */
  onStartTestOut?: (level: string) => Promise<boolean>;
}) {
  const { surface } = host;
  const asked = host.surface === "onboarding" && host.mode === "direct";
  const earned = useHeldMissions();
  const [phase, setPhase] = useState(() => getFirstPhase({ asked, initial, surface }));

  const [bank, setBank] = useState<BankWait>(() =>
    initial?.status === "preparing" && phase.kind === "waiting"
      ? updateBankWait({ preparing: initial, wait: INITIAL_BANK_WAIT })
      : INITIAL_BANK_WAIT,
  );

  const finish = async (attemptId: string) => {
    const finished = await untilNavigation(actions.finish(attemptId).catch(() => null));

    if (finished === LEFT) {
      return true;
    }

    if (!finished) {
      setPhase({ attemptId, kind: "finish" });
      setFailed(true);
      return false;
    }

    const { onboardingMissions, ...result } = finished;
    earned.hold(onboardingMissions);
    setPhase({ kind: "result", ...result });
    return true;
  };

  /** A test that asks nothing more closes in the same save. */
  const show = async (view: LanguageLevelTestView, attemptId: string): Promise<boolean> => {
    if (view.status === "preparing") {
      setBank((current) => updateBankWait({ preparing: view, wait: current }));
      setPhase({ attemptId, kind: "waiting" });
      return true;
    }

    if (view.next.kind !== "question" && view.next.kind !== "confirmation") {
      return finish(attemptId);
    }

    startTransition(() => setPhase({ attemptId, failures: 0, kind: "test", test: view }));
    return true;
  };

  const start = async () => {
    analytics.markStarted();
    const view = await untilNavigation(actions.start().catch(() => null));

    if (view === LEFT) {
      return true;
    }

    return view?.attemptId ? show(view, view.attemptId) : false;
  };

  const open = async (view: LanguageLevelTestView | null) => {
    const next = toOpenedLevelTestPhase({ surface, view });

    if (next.kind === "offer" && asked) {
      if (!(await start())) {
        setPhase({ kind: "loadFailed" });
      }

      return;
    }

    if (view?.attemptId && (next.kind === "waiting" || next.kind === "finish")) {
      await show(view, view.attemptId);
      return;
    }

    setPhase(next);
  };

  const visit = useTestVisit<LanguageLevelTestView | null>({
    keeps: (view) => screenOf(toOpenedLevelTestPhase({ surface, view })) === screenOf(phase),
    markOpened: analytics.markOpened,
    onFirstOpen: initial ? () => open(initial) : undefined,
    onRead: open,
    read: actions.get,
    ready: phase.kind !== "loading",
  });

  const { failed, isPending, pressed, reopen, run, save, setFailed } = visit;

  const poll = usePoll({
    active: phase.kind === "waiting" && !isBankStopped(bank),
    intervalMs: POLL_MS,
    onPoll: async (signal) => {
      const view = await actions.get();

      if (!view) {
        throw new Error("The level test couldn't be read");
      }

      if (view.attemptId && !signal.aborted) {
        await show(view, view.attemptId);
      }
    },
  });

  /** Writing the questions again, only from the learner's "Try again". */
  const retry = () =>
    run(async () => {
      const started = await untilNavigation(actions.prepare().catch(() => false));

      if (started === LEFT) {
        return;
      }

      setBank((current) =>
        current.preparing ? askedBankWait({ preparing: current.preparing, started }) : current,
      );
    });

  return {
    bankRun: toBankRun({ poll: poll.status, recheck: poll.restart, retry, wait: bank }),
    failed,
    isPending,
    /** Answers and Stop share one pending save, so the question waits while either saves. */
    onAnswer: (from: TestPhase) => (input: Omit<LevelTestAnswerInput, "attemptId">) =>
      run(async () => {
        const view = await sendLevelAnswer({
          actions,
          input: { ...input, attemptId: from.attemptId },
          retry: from.failures > 0,
        }).catch(() => null);

        if (view === LEFT) {
          return;
        }

        if (!view) {
          setPhase(countQuestionFailure);
          return;
        }

        if (view.attemptId !== from.attemptId || view.result?.attemptId === from.attemptId) {
          startTransition(() => setPhase(toOpenedLevelTestPhase({ surface, view })));
          return;
        }

        await show(view, from.attemptId);
      }),
    onLeave: (button: Exclude<TestPressed, null>) => save(button, () => earned.goOn(onLeave)),
    onOpenLesson: (lessonId: string, openLesson?: (lessonId: string) => Promise<boolean>) =>
      save("main", () => earned.goOn(() => openLesson?.(lessonId) ?? onLeave())),
    onRetake: (offer: Extract<LevelTestPhase, { kind: "offer" }>["offer"]) =>
      setPhase({ kind: "offer", offer }),
    onStart: () => save("main", start),
    onStop: (attemptId: string) => save("other", () => finish(attemptId)),
    onTestOut: (level: string, button: Exclude<TestPressed, null>) =>
      save(button, () => onStartTestOut?.(level).catch(() => false) ?? Promise.resolve(false)),
    /** A read of the question on screen, such as its recording arriving: a failed save still shows. */
    onView: (attemptId: string) => (view: ReadyLevelTest) =>
      setPhase((current) =>
        current.kind === "test" && current.attemptId === attemptId
          ? { ...current, test: view }
          : current,
      ),
    phase,
    pressed,
    reopen,
  };
}
