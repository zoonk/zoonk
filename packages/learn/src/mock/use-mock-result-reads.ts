"use client";

import { type MockView } from "@zoonk/core/exams/mocks/mock-contract";
import { settleWithin } from "@zoonk/utils/timeout";
import { useEffect, useEffectEvent, useState } from "react";
import { usePoll } from "../_utils/use-poll";
import { type MockActions, type MockEssayGradingStatus } from "./mock-context";

/** Essays grade at once, about 9 to 17 s each and up to 24 s on the fallback model. */
const ESSAY_GRADING_TIMEOUT_MS = 120_000;

/** What a hand-in earned is usually recorded within a second or two of it. */
const SETTLING_POLL_MS = 1000;
const SETTLING_SLOW = { afterMs: 10_000, intervalMs: 3000 } as const;

/** A settlement still pending this long after this device's hand-in may have lost its start. */
const SETTLING_WAKE_MS = 5000;

export function isSettling(view: MockView): boolean {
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

/**
 * Reads the mock again until what it earned is recorded, and once asks again for a hand-in made on
 * this device that stays pending, which starts its settlement if its first start was lost.
 */
export function useSettlement({
  actions,
  handedInAt,
  setView,
  view,
}: {
  actions: MockActions;
  handedInAt: number | null;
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
    const next = await actions.finish().catch(() => null);

    if (next && next.mockId === view.mockId) {
      setView(next);
    }
  });

  useEffect(() => {
    if (!settling || woken || handedInAt === null) {
      return;
    }

    const timer = setTimeout(
      () => void wake(),
      Math.max(0, handedInAt + SETTLING_WAKE_MS - Date.now()),
    );

    return () => clearTimeout(timer);
  }, [handedInAt, settling, woken]);
}
