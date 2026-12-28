"use client";

import { type MockView } from "@zoonk/core/exams/mocks/mock-contract";
import { settleWithin } from "@zoonk/utils/timeout";
import { useEffect, useEffectEvent, useState } from "react";
import { usePoll } from "../_utils/use-poll";
import { type MockActions, type MockEssayGradingStatus, type MockHandIn } from "./mock-context";

/** Essays grade at once, so this is well past how long they take, on the fallback model too. */
const ESSAY_GRADING_TIMEOUT_MS = 120_000;

/** What a hand-in earned is usually recorded within a second or two of it. */
const SETTLING_POLL_MS = 1000;
const SETTLING_SLOW = { afterMs: 10_000, intervalMs: 3000 } as const;

/** A settlement still pending this long after this device's hand-in may have lost its start. */
const SETTLING_WAKE_MS = 5000;

function isSettling(view: MockView): boolean {
  return view.status === "handedIn" || view.settling;
}

function countGradedEssays(view: MockView) {
  return view.essays.filter((essay) => essay.status === "graded").length;
}

export function useEssayGrading({
  actions,
  setView,
  view,
}: {
  actions: MockActions;
  setView: (view: MockView) => void;
  view: MockView;
}) {
  const [retry, setRetry] = useState<MockEssayGradingStatus>("idle");
  const grading = view.essays.some((essay) => essay.grading);

  usePoll({
    active: grading,
    intervalMs: 3000,
    onPoll: async (signal) => {
      const next = await actions.readResult().catch(() => null);

      if (!signal.aborted && next?.status === "finished" && next.mockId === view.mockId) {
        if (countGradedEssays(next) > countGradedEssays(view)) {
          actions.onEssayGraded();
        }

        setView(next);
      }
    },
    startNow: false,
    timeoutMs: Number.POSITIVE_INFINITY,
  });

  async function gradeEssays() {
    setRetry("grading");

    const settled = await settleWithin({
      ms: ESSAY_GRADING_TIMEOUT_MS,
      request: actions.gradeEssays,
    }).catch(() => null);

    const outcome = settled?.status === "settled" ? settled.value : null;

    if (!outcome) {
      setRetry("failed");
      return;
    }

    setView(outcome.mock);
    setRetry("idle");
  }

  return { essayGrading: grading ? ("grading" as const) : retry, gradeEssays };
}

/** The mission this device's hand-in finished is kept for the result's story. */
export function useHandedIn() {
  const [onboardingMissions, setOnboardingMissions] =
    useState<MockHandIn["onboardingMissions"]>(null);

  async function readHandedIn(sent: Promise<MockHandIn | null>): Promise<MockView | null> {
    const handedIn = await sent;

    // A repeated hand-in names nothing, so it never takes back what the first one finished.
    if (handedIn?.onboardingMissions?.finished.length) {
      setOnboardingMissions(handedIn.onboardingMissions);
    }

    return handedIn?.mock ?? null;
  }

  return { onboardingMissions, readHandedIn };
}

/**
 * Reads the mock again until what it earned is recorded, and once asks again for a hand-in still
 * pending a few seconds after the screen saw it pending, which starts its settlement if its first
 * start was lost.
 */
export function useSettlement({
  actions,
  onHandedIn,
  setView,
  view,
}: {
  actions: MockActions;
  onHandedIn: (sent: Promise<MockHandIn | null>) => Promise<MockView | null>;
  setView: (view: MockView) => void;
  view: MockView;
}) {
  const settling = isSettling(view);
  const [woken, setWoken] = useState(false);

  usePoll({
    active: settling,
    intervalMs: SETTLING_POLL_MS,
    onPoll: async (signal) => {
      const next = await actions.readResult().catch(() => null);

      if (!signal.aborted && next && next.mockId === view.mockId) {
        setView(next);
      }
    },
    slowAfter: SETTLING_SLOW,
    startNow: false,
    timeoutMs: Number.POSITIVE_INFINITY,
  });

  const wake = useEffectEvent(async () => {
    setWoken(true);
    const next = await onHandedIn(actions.finish()).catch(() => null);

    if (next && next.mockId === view.mockId) {
      setView(next);
    }
  });

  useEffect(() => {
    if (!settling || woken) {
      return;
    }

    const timer = setTimeout(() => void wake(), SETTLING_WAKE_MS);
    return () => clearTimeout(timer);
  }, [settling, woken]);
}
