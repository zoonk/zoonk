"use client";

import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { createContext, use, useLayoutEffect, useOptimistic } from "react";
import {
  type LearnerSummarySeedValue,
  type LearnerSummaryState,
} from "../../lib/learner/learner-snapshot";
import { getLearnerSummaryState, mergeLearnerSummarySeed } from "../../lib/learner/learner-store";
import { useLearnerSummary } from "../../lib/learner/use-learner-summary";

type Seed = Promise<LearnerSummarySeedValue>;

type SeedChannel = PromiseWithResolvers<LearnerSummarySeedValue | null>;

type Frame = {
  channel: SeedChannel;
  keepVisitor: (value: boolean) => void;
  startingAsVisitor: boolean;
};

const LearnerSeedContext = createContext<Frame | null>(null);

/** Only the frame waits for the new goal. The tap still verifies the guest as soon as they sign in. */
export function useKeepVisitorFrame() {
  const frame = use(LearnerSeedContext);

  return () => {
    if (getLearnerSummaryState().status === "visitor") {
      frame?.keepVisitor(true);
    }
  };
}

/** The frame is drawn before the page under it, so it waits for the page's answer. */
export function LearnerSeedChannel({ children }: { children: React.ReactNode }) {
  const channel = useFirstValue(() => Promise.withResolvers<LearnerSummarySeedValue | null>());
  const [startingAsVisitor, keepVisitor] = useOptimistic(false);

  return (
    <LearnerSeedContext value={{ channel, keepVisitor, startingAsVisitor }}>
      {children}
    </LearnerSeedContext>
  );
}

function SeedMerge({ seed }: { seed: Seed }) {
  const value = use(seed);

  useLayoutEffect(() => {
    mergeLearnerSummarySeed(value);
  }, [value]);

  return null;
}

/** Given while rendering, so the frame can use it in the same server render and hydration; only the first counts. */
export function ProvideLearnerSeed({ seed }: { seed: Seed | null }) {
  use(LearnerSeedContext)?.channel.resolve(seed);
  return seed && <SeedMerge seed={seed} />;
}

/**
 * Only server rendering and hydration need the seed. A client mount follows the store from its first
 * render. The page under the frame, which also gives the store its seed, can hydrate much later, so
 * the frame gives it as it mounts: otherwise it would forget the learner it has just drawn.
 */
export function useFrameLearner(): LearnerSummaryState {
  const state = useLearnerSummary();
  const frame = use(LearnerSeedContext);
  const mounted = useIsMounted();
  const seed = !mounted && frame ? use(frame.channel.promise) : null;

  useLayoutEffect(() => {
    if (seed && getLearnerSummaryState().status === "not-loaded") {
      mergeLearnerSummarySeed(seed);
    }
  }, [seed]);

  if (!mounted) {
    return seed ?? state;
  }

  if (frame?.startingAsVisitor && state.status === "ready" && state.summary.identity.isAnonymous) {
    return { status: "visitor" };
  }

  return state;
}
