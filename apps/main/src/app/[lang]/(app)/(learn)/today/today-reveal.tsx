"use client";

import { WEB_ONBOARDING_ACTIONS } from "@/app/[lang]/(app)/(onboarding)/start/onboarding-client-actions";
import { type ReadyLessonsPage } from "@zoonk/core/catalog/ready-lesson-contract";
import { type RevealedPlan } from "@zoonk/learn/onboarding/onboarding-actions";
import { OnboardingEmbedded, OnboardingFrame } from "@zoonk/learn/onboarding/onboarding-frame";
import { PlanReveal } from "@zoonk/learn/onboarding/steps/plan-reveal";
import { ReadyLessons } from "@zoonk/learner-web/components/learn/ready-lessons";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { getTailorHref } from "@zoonk/learner-web/lib/goals/goal-opens-href";
import { getGoalLessonHref } from "@zoonk/learner-web/lib/lessons/lesson-origin";
import { useOpenStop } from "@zoonk/learner-web/lib/session/use-stop-taps";

type PlanRevealProps = React.ComponentProps<typeof PlanReveal>;

/**
 * Today while the plan waits to be shown: the plan's reveal itself, in Today's frame, so lesson 1 is
 * one press away. Starting ends the reveal.
 */
export function TodayReveal({
  banner,
  goal,
  guide,
  initialPlan,
  questionsLeft,
  readyLessons,
  userId,
}: {
  banner: React.ReactNode;
  goal: PlanRevealProps["goal"];
  guide: PlanRevealProps["guide"];
  initialPlan: RevealedPlan;
  questionsLeft: boolean;
  readyLessons: ReadyLessonsPage;
  userId: string;
}) {
  const router = useRouter();
  const openStop = useOpenStop(userId);
  const place = { goalId: goal.id, today: true };

  return (
    <OnboardingEmbedded header={banner} leads>
      <OnboardingFrame>
        <ReadyLessons firstPage={readyLessons} origin={place}>
          <PlanReveal
            key={goal.id}
            actions={WEB_ONBOARDING_ACTIONS}
            firstLesson={null}
            goal={goal}
            guide={guide}
            initialPlan={initialPlan}
            lessonHref={(lessonId) => getGoalLessonHref({ lessonId, place })}
            onTailor={questionsLeft ? () => router.push(getTailorHref(goal.id)) : undefined}
            openStop={openStop}
            run={null}
            subject={goal.displayName}
            toToday={() => router.refresh()}
          />
        </ReadyLessons>
      </OnboardingFrame>
    </OnboardingEmbedded>
  );
}
