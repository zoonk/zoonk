"use client";

import {
  WEB_ONBOARDING_ACTIONS,
  useWebOnboardingRoutes,
} from "@/app/[lang]/(app)/(onboarding)/start/onboarding-client-actions";
import { useOpenStop } from "@/app/[lang]/(app)/(onboarding)/start/use-open-stop";
import { useRouter } from "@/i18n/navigation";
import { type RevealedPlan } from "@zoonk/learn/onboarding/onboarding-actions";
import { OnboardingEmbedded, OnboardingFrame } from "@zoonk/learn/onboarding/onboarding-frame";
import { PlanReveal } from "@zoonk/learn/onboarding/steps/plan-reveal";

/**
 * Today while the plan waits to be shown: the plan's reveal itself, in Today's frame, so lesson 1 is
 * one press away. Starting ends the reveal.
 */
export function TodayReveal({
  banner,
  goalId,
  goalName,
  initialPlan,
  userId,
}: {
  banner: React.ReactNode;
  goalId: string;
  goalName: string;
  initialPlan: RevealedPlan;
  userId: string;
}) {
  const router = useRouter();
  const openStop = useOpenStop(userId);
  const routes = useWebOnboardingRoutes();

  return (
    <OnboardingEmbedded header={banner} leads>
      <OnboardingFrame>
        <PlanReveal
          key={goalId}
          actions={WEB_ONBOARDING_ACTIONS}
          firstLesson={null}
          goalId={goalId}
          goalName={goalName}
          initialPlan={initialPlan}
          lessonHref={routes.lesson}
          library={null}
          openStop={openStop}
          run={null}
          toToday={() => router.refresh()}
        />
      </OnboardingFrame>
    </OnboardingEmbedded>
  );
}
