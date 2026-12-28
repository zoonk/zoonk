"use client";

import { createOnDemand } from "@zoonk/ui/lib/on-demand";
import { type LearnerSummaryState } from "../lib/learner/learner-snapshot";
import { hasSessionHint } from "../lib/learner/session-hint";

/**
 * What the frame draws for a learner: their tabs, goals, level and account. Most people who open a
 * public page have no session, so their browser never downloads it.
 */
const learnerParts = createOnDemand(() => import("./learner-parts-code"));

const isServer = typeof document === "undefined";

// With the frame's own code, so whoever has a session doesn't wait for one after the other.
if (isServer || hasSessionHint()) {
  void learnerParts.load();
}

/**
 * Null for a visitor, and while it loads for someone found to have a session late. The first paint of
 * someone with a session holds what the server drew until the code is here.
 */
export function useLearnerParts(learner: LearnerSummaryState) {
  const isWanted = isServer || learner.status === "ready" || hasSessionHint();
  return learnerParts.useModule({ enabled: isWanted && learner.status !== "visitor" });
}

/** For what the server drew before it's known who's reading: it stays as it came until the code is here. */
export function useDrawnLearnerParts() {
  return learnerParts.useModuleOnceLoaded();
}
