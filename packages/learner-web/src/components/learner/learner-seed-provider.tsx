"use client";

import { AfterHydration } from "@zoonk/ui/components/after-hydration";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { Suspense, createContext, use, useLayoutEffect, useOptimistic } from "react";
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
  pageShown: PromiseWithResolvers<null>;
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
  const pageShown = useFirstValue(() => Promise.withResolvers<null>());
  const [startingAsVisitor, keepVisitor] = useOptimistic(false);

  return (
    <LearnerSeedContext value={{ channel, keepVisitor, pageShown, startingAsVisitor }}>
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
export function ProvideLearnerSeed({
  children,
  seed,
}: {
  children?: React.ReactNode;
  seed: Seed | null;
}) {
  use(LearnerSeedContext)?.channel.resolve(seed);

  return (
    <>
      {children}
      {seed && (
        <AfterHydration>
          <Suspense fallback={null}>
            <SeedMerge seed={seed} />
          </Suspense>
        </AfterHydration>
      )}
    </>
  );
}

export function FramePart({
  children,
  fallback,
}: {
  children: React.ReactNode;
  fallback: React.ReactNode;
}) {
  return (
    <Suspense fallback={fallback}>
      <InFrameContext value>{children}</InFrameContext>
    </Suspense>
  );
}

const InFrameContext = createContext(false);

/** The page's content draws it, so the frame's parts come with it. */
export function PageShown() {
  use(LearnerSeedContext)?.pageShown.resolve(null);
  return null;
}

/** Only server rendering and hydration need the seed. A client mount follows the store from its first render. */
export function useFrameLearner(): LearnerSummaryState {
  const state = useLearnerSummary();
  const frame = use(LearnerSeedContext);
  const mounted = useIsMounted();
  const inFrame = use(InFrameContext);

  if (!mounted && frame) {
    if (inFrame) {
      use(frame.pageShown.promise);
    }

    return use(frame.channel.promise) ?? state;
  }

  if (frame?.startingAsVisitor && state.status === "ready" && state.summary.identity.isAnonymous) {
    return { status: "visitor" };
  }

  return state;
}
