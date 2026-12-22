"use client";

import { markPlanRevealedAction } from "@/app/[lang]/(app)/(onboarding)/start/plan-reveal-action";
import { type LibraryLessonCompletion } from "@zoonk/core/lesson-player/contract";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { usePlayMissionDone } from "@zoonk/learn/missions/mission-done-context";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { getRevealHref } from "@zoonk/learner-web/lib/goals/goal-opens-href";
import { getGoalSetupHref } from "@zoonk/learner-web/lib/goals/goal-start-hrefs";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";

/** The player's slot for lesson 1's See plan. */
export function renderSeePlan(reveal: NonNullable<LibraryLessonCompletion["planReveal"]>) {
  return <SeePlanPress reveal={reveal} />;
}

/**
 * Lesson 1's See plan: the press counts "See your plan", so a mission it finished plays its moment
 * before the plan opens. A plan still being built opens on its wait, where See plan counts.
 */
function SeePlanPress({ reveal }: { reveal: NonNullable<LibraryLessonCompletion["planReveal"]> }) {
  const t = useExtracted();
  const router = useRouter();
  const playMissionDone = usePlayMissionDone();
  const [pending, startTransition] = useTransition();

  const press = () =>
    startTransition(async () => {
      if (!reveal.planReady) {
        router.push(getGoalSetupHref(reveal.goalId));
        return;
      }

      const { data: saved } = await safeAsync(() => markPlanRevealedAction(reveal.goalId));
      playMissionDone(saved?.onboardingMissions, () => router.push(getRevealHref(reveal.goalId)));
    });

  return (
    <EnterButton busy={pending} onClick={press}>
      {t("See plan")}
    </EnterButton>
  );
}
