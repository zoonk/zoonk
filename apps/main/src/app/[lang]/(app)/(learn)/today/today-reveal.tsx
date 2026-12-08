"use client";

import {
  WEB_ONBOARDING_ACTIONS,
  useWebOnboardingRoutes,
} from "@/app/[lang]/(app)/(onboarding)/start/onboarding-client-actions";
import { useRouter } from "@/i18n/navigation";
import { getGoalBasesAdvice } from "@/lib/goals/goal-bases-advice";
import { findGoalTimeToCover } from "@/lib/goals/goal-time-advice";
import { WebDayStepOpenerProvider } from "@/lib/session/day-step-opener";
import { type LearnBuddy } from "@zoonk/learn/buddies/use-buddy-name";
import { type PlanActions } from "@zoonk/learn/journey/journey-screen";
import { type RevealedPlan } from "@zoonk/learn/onboarding/onboarding-actions";
import { OnboardingEmbedded, OnboardingFrame } from "@zoonk/learn/onboarding/onboarding-frame";
import { PlanReveal } from "@zoonk/learn/onboarding/steps/plan-reveal";

/**
 * Today while the plan waits to be shown: the plan's reveal itself, in Today's frame, so lesson 1 is
 * one press away. Starting ends the reveal, and Today reads its first day.
 */
export function TodayReveal({
  banner,
  buddy,
  goal,
  goalId,
  initialPlan,
  isGuest,
  planActions,
  userId,
}: {
  banner: React.ReactNode;
  buddy: LearnBuddy | null;
  goal: Parameters<typeof PlanReveal>[0]["goal"];
  goalId: string;
  initialPlan: RevealedPlan;
  isGuest: boolean;
  planActions: Omit<PlanActions, "adviseOnBases" | "findTimeToCover" | "readPlanAgain">;
  userId: string;
}) {
  const router = useRouter();
  const routes = useWebOnboardingRoutes();

  return (
    <WebDayStepOpenerProvider userId={userId}>
      <OnboardingEmbedded header={banner} leads>
        <OnboardingFrame>
          <PlanReveal
            key={goalId}
            actions={WEB_ONBOARDING_ACTIONS}
            buddy={buddy}
            firstLesson={null}
            focusTestHref={routes.focusTest(goalId)}
            goal={goal}
            goalId={goalId}
            initialPlan={initialPlan}
            isGuest={isGuest}
            lessonHref={routes.lesson}
            library={null}
            planActions={{
              ...planActions,
              adviseOnBases: () => getGoalBasesAdvice(goalId),
              findTimeToCover: () => findGoalTimeToCover({ goalId }),
            }}
            planLinkHref={routes.planLink}
            run={null}
            signUpHref={routes.signUp}
            toToday={() => router.refresh()}
          />
        </OnboardingFrame>
      </OnboardingEmbedded>
    </WebDayStepOpenerProvider>
  );
}
