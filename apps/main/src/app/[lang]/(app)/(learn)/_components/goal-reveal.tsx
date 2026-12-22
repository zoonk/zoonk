"use client";

import { WEB_ONBOARDING_ACTIONS } from "@/app/[lang]/(app)/(onboarding)/start/onboarding-client-actions";
import { ReadyLessons } from "@/components/learn/ready-lessons";
import { useRouter } from "@/i18n/navigation";
import { getTailorHref } from "@/lib/goals/goal-opens-href";
import { getGoalLessonHref } from "@/lib/public/public-hrefs";
import { useOpenStop } from "@/lib/session/use-stop-taps";
import { type ReadyLessonsPage } from "@zoonk/core/catalog/ready-lesson-contract";
import { useStepOpenFailedToast } from "@zoonk/learn/_components/step-open-failed";
import { type OpenStop, type RevealedPlan } from "@zoonk/learn/onboarding/onboarding-actions";
import { OnboardingEmbedded, OnboardingFrame } from "@zoonk/learn/onboarding/onboarding-frame";
import { PlanReveal } from "@zoonk/learn/onboarding/steps/plan-reveal";

type PlanRevealProps = React.ComponentProps<typeof PlanReveal>;

/**
 * Today and Plan while the plan waits to be shown: the plan's reveal itself, in the tab's frame, so
 * the first lesson is one press away. Starting ends the reveal.
 */
export function GoalReveal({
  goal,
  guide,
  header,
  initialPlan,
  questionsLeft,
  readyLessons,
  titled,
  toToday,
  userId,
}: {
  goal: PlanRevealProps["goal"];
  guide: PlanRevealProps["guide"];
  header: React.ReactNode;
  initialPlan: RevealedPlan;
  questionsLeft: boolean;
  readyLessons: ReadyLessonsPage;
  /** The header holds the page's title. */
  titled?: boolean;
  toToday: () => void;
  userId: string;
}) {
  const router = useRouter();
  const startStop = useOpenStop(userId);
  const openFailed = useStepOpenFailedToast();
  const place = { goalId: goal.id, today: true };

  // The save already ended the reveal, so a step that then fails to open is started again from Today.
  const openStop: OpenStop = async (stop) => {
    if (!(await startStop(stop))) {
      openFailed();
      toToday();
    }

    return true;
  };

  return (
    <OnboardingEmbedded header={header} leads titled={titled}>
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
            toToday={toToday}
          />
        </ReadyLessons>
      </OnboardingFrame>
    </OnboardingEmbedded>
  );
}
