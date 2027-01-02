"use client";

import { useStepOpenFailedToast } from "@zoonk/learn/_components/step-open-failed";
import { type OpenStop, type RevealedPlan } from "@zoonk/learn/onboarding/onboarding-actions";
import { OnboardingEmbedded, OnboardingFrame } from "@zoonk/learn/onboarding/onboarding-frame";
import { PlanReveal } from "@zoonk/learn/onboarding/steps/plan-reveal";
import { useRouter } from "../i18n/navigation";
import { getTailorHref } from "../lib/goals/goal-opens-href";
import { getGoalSetupHref } from "../lib/goals/goal-start-hrefs";
import { getGoalLessonHref } from "../lib/lessons/lesson-origin";
import { useOpenStop } from "../lib/session/use-stop-taps";
import { WEB_ONBOARDING_ACTIONS } from "../onboarding/onboarding-client-actions";

type PlanRevealProps = React.ComponentProps<typeof PlanReveal>;

/**
 * Learn and Full plan while the plan waits to be shown: the plan's reveal itself, in the tab's frame, so
 * the first lesson is one press away. Starting ends the reveal.
 */
export function GoalReveal({
  exam,
  goal,
  guide,
  header,
  initialPlan,
  questionsLeft,
  titled,
  toLearn,
  userId,
}: {
  exam: PlanRevealProps["exam"];
  goal: PlanRevealProps["goal"];
  guide: PlanRevealProps["guide"];
  header: React.ReactNode;
  initialPlan: RevealedPlan;
  questionsLeft: boolean;
  /** The header holds the page's title. */
  titled?: boolean;
  toLearn: () => void;
  userId: string;
}) {
  const router = useRouter();
  const startStop = useOpenStop(userId);
  const openFailed = useStepOpenFailedToast();
  const place = { goalId: goal.id, home: true };

  // The save already ended the reveal, so a step that then fails to open is started again from Learn.
  const openStop: OpenStop = async (stop) => {
    if (!(await startStop(stop))) {
      openFailed();
      toLearn();
    }

    return true;
  };

  return (
    <OnboardingEmbedded header={header} leads titled={titled}>
      <OnboardingFrame>
        <PlanReveal
          key={goal.id}
          actions={WEB_ONBOARDING_ACTIONS}
          exam={exam}
          firstLesson={null}
          goal={goal}
          guide={guide}
          initialPlan={initialPlan}
          lessonHref={(lessonId) => getGoalLessonHref({ lessonId, place })}
          onAsking={() => router.push(getGoalSetupHref(goal.id))}
          onTailor={questionsLeft ? () => router.push(getTailorHref(goal.id)) : undefined}
          openStop={openStop}
          run={null}
          subject={goal.displayName}
          tailor={false}
          toLearn={toLearn}
        />
      </OnboardingFrame>
    </OnboardingEmbedded>
  );
}
