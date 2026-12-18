"use client";

import { type PathOnboardingStep } from "@zoonk/core/view-models/onboarding/onboarding-steps";
import { type ReactNode, createContext, use, useEffect, useMemo, useRef } from "react";
import { useVisibleWait } from "../generation/use-visible-wait";
import { useLearnAnalytics } from "../learn-context";

type GoalClock = { goalId: string; onboardingId?: string };
const ClockContext = createContext<GoalClock | null>(null);

function useOnboardingClock() {
  return use(ClockContext);
}

export function useOnboardingWait(surface: string, enabled = true): void {
  const clock = useOnboardingClock();
  const { track } = useLearnAnalytics();
  useVisibleWait({ ...clock, contentKind: "curriculum", enabled, surface, track });
}

export function OnboardingClock({
  children,
  goalId,
  onboardingId,
  step,
}: GoalClock & { children: ReactNode; step: PathOnboardingStep }) {
  const value = useMemo(() => ({ goalId, onboardingId }), [goalId, onboardingId]);

  return (
    <ClockContext value={value}>
      {step !== "plan" && <OnboardingQuestionShown step={step} />}
      {children}
    </ClockContext>
  );
}

function OnboardingQuestionShown({ step }: { step: PathOnboardingStep }) {
  const clock = useOnboardingClock();
  const { track } = useLearnAnalytics();

  const shown = useRef<string | null>(null);

  useEffect(() => {
    const key = `${clock?.goalId}:${step}`;

    const show = () => {
      if (clock && document.visibilityState === "visible" && shown.current !== key) {
        shown.current = key;

        track({
          name: "Onboarding Progressed",
          properties: {
            at: Date.now(),
            goal_id: clock.goalId,
            onboarding_id: clock.onboardingId,
            question: step,
            stage: "question_shown",
          },
        });
      }
    };

    show();
    document.addEventListener("visibilitychange", show);
    return () => document.removeEventListener("visibilitychange", show);
  }, [clock, step, track]);

  return null;
}
