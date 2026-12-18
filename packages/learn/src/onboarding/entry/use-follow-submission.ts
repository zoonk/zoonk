"use client";

import { type OnboardingDraftView } from "@zoonk/core/view-models/onboarding/onboarding-contract";
import { useEffect, useEffectEvent } from "react";
import { forgetHandedOffGoal, getHandedOffGoal } from "./understanding-start";
import { type useSubmitUnderstanding } from "./use-submit-understanding";

/**
 * A goal sent from another page goes on here; a replayed mount, or the page shown again after the
 * learner went elsewhere, follows the same send again until its outcome is taken.
 */
export function useFollowSubmission({
  draft,
  submission: { follow, settle },
  takes,
}: {
  draft: OnboardingDraftView | null;
  submission: ReturnType<typeof useSubmitUnderstanding>;
  takes: boolean;
}) {
  const settleShown = useEffectEvent((shown: OnboardingDraftView) => settle(shown));

  useEffect(() => {
    if (draft) {
      settleShown(draft);
    }
  }, [draft]);

  const followHandedOff = useEffectEvent(async (signal: AbortSignal) => {
    const handedOff = getHandedOffGoal();

    if (!handedOff) {
      return;
    }

    await follow({ ...handedOff, signal });

    if (!signal.aborted) {
      forgetHandedOffGoal(handedOff);
    }
  });

  useEffect(() => {
    if (!takes) {
      return;
    }

    const controller = new AbortController();
    void followHandedOff(controller.signal);
    return () => controller.abort();
  }, [takes]);

  return () => {
    const handoff = takes ? getHandedOffGoal() : null;

    if (handoff) {
      forgetHandedOffGoal(handoff);
    }
  };
}
