"use client";

import { WEB_ONBOARDING_ACTIONS } from "@/app/[lang]/(app)/(onboarding)/start/onboarding-client-actions";
import { TryLessons } from "@/components/learn/try-lessons";
import { useRouter } from "@/i18n/navigation";
import { getTailorHref } from "@/lib/goals/goal-opens-href";
import { getGoalLessonHref } from "@/lib/public/public-hrefs";
import { useOpenStop } from "@/lib/session/use-stop-taps";
import { type ReadyLesson as SampleLesson } from "@zoonk/core/catalog/ready-lesson-contract";
import { type RevealedPlan } from "@zoonk/learn/onboarding/onboarding-actions";
import { OnboardingEmbedded, OnboardingFrame } from "@zoonk/learn/onboarding/onboarding-frame";
import { PlanReveal } from "@zoonk/learn/onboarding/steps/plan-reveal";

type PlanRevealProps = React.ComponentProps<typeof PlanReveal>;

/**
 * Today while the plan waits to be shown: the plan's reveal itself, in Today's frame, so lesson 1 is
 * one press away. Starting ends the reveal.
 */
export function TodayReveal({
  banner,
  goal,
  initialPlan,
  questionsLeft,
  sampleLessons,
  userId,
}: {
  banner: React.ReactNode;
  goal: PlanRevealProps["goal"];
  initialPlan: RevealedPlan;
  questionsLeft: boolean;
  sampleLessons: SampleLesson[];
  userId: string;
}) {
  const router = useRouter();
  const openStop = useOpenStop(userId);
  const place = { goalId: goal.id, today: true };

  return (
    <OnboardingEmbedded header={banner} leads>
      <OnboardingFrame>
        <TryLessons lessons={sampleLessons} origin={place}>
          <PlanReveal
            key={goal.id}
            actions={WEB_ONBOARDING_ACTIONS}
            firstLesson={null}
            goal={goal}
            initialPlan={initialPlan}
            lessonHref={(lessonId) => getGoalLessonHref({ lessonId, place })}
            onTailor={questionsLeft ? () => router.push(getTailorHref(goal.id)) : undefined}
            openStop={openStop}
            run={null}
            subject={goal.displayName}
            toToday={() => router.refresh()}
          />
        </TryLessons>
      </OnboardingFrame>
    </OnboardingEmbedded>
  );
}
