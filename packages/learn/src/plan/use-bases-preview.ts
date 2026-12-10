"use client";

import { safeAsync } from "@zoonk/utils/error";
import { settleWithin } from "@zoonk/utils/timeout";
import { useEffect, useEffectEvent, useState } from "react";
import { type ChangeEffect } from "../plan-diff/change-names";
import { getPlanAdviceRevision } from "./plan-advice-revision";
import { type PathChangePreview, usePlanScreen } from "./plan-context";
import { type BaseChoice } from "./use-bases-texts";

const PREVIEW_DELAY_MS = 300;
const PREVIEW_TIMEOUT_MS = 45_000;

/** `effect` is null for a pick that leaves the plan's lessons as they are. */
export type BasesPreview =
  | { effect: ChangeEffect | null; status: "ready" }
  | { status: "failed" | "idle" | "loading" };

function toBasesPreview(preview: PathChangePreview | null): BasesPreview {
  if (!preview?.ready) {
    return { status: "failed" };
  }

  const moves = preview.effect && preview.effect.lessonsAdded + preview.effect.lessonsRemoved > 0;
  return { effect: moves ? preview.effect : null, status: "ready" };
}

/**
 * What the picks would change. An answer counts only for the picks and the plan it was asked for,
 * so a refresh with the same plan neither drops it nor asks again.
 */
export function useBasesPreview(choices: { choice: BaseChoice; skillId: string }[]) {
  const { actions, plan } = usePlanScreen();
  const [answer, setAnswer] = useState<{ key: string; preview: BasesPreview } | null>(null);
  const [tries, setTries] = useState(0);
  const key = JSON.stringify([getPlanAdviceRevision(plan), choices, tries]);
  const idle = choices.length === 0;

  const ask = useEffectEvent(async (asked: string, signal: AbortSignal) => {
    const { data } = await safeAsync(() =>
      settleWithin({
        ms: PREVIEW_TIMEOUT_MS,
        request: () => actions.preview([{ choices, kind: "setBaseChoices" }]),
      }),
    );

    if (!signal.aborted) {
      setAnswer({
        key: asked,
        preview: toBasesPreview(data?.status === "settled" ? data.value : null),
      });
    }
  });

  useEffect(() => {
    if (idle) {
      return;
    }

    const asked = new AbortController();
    const timer = setTimeout(() => void ask(key, asked.signal), PREVIEW_DELAY_MS);

    return () => {
      asked.abort();
      clearTimeout(timer);
    };
  }, [idle, key]);

  const pending: BasesPreview = { status: idle ? "idle" : "loading" };

  return {
    preview: !idle && answer?.key === key ? answer.preview : pending,
    retry: () => setTries((count) => count + 1),
  };
}
