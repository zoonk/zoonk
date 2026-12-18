"use client";

import { markPlanRevealedAction } from "@/app/[lang]/(app)/(onboarding)/start/plan-reveal-action";
import { useRouter } from "@/i18n/navigation";
import { getRevealHref } from "@/lib/goals/goal-opens-href";
import { useLearnerSummary } from "@/lib/learner/use-learner-summary";
import { getGoalSetupHref } from "@/lib/public/public-hrefs";
import { trackEvent } from "@zoonk/core/analytics/client";
import { type LibraryLessonCompletion } from "@zoonk/core/lesson-player/contract";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useMissionDoneLayer } from "@zoonk/learn/missions/mission-done-layer";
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
  const learner = useLearnerSummary();
  const buddy = learner.status === "ready" ? learner.summary.buddy : null;
  const t = useExtracted();
  const router = useRouter();
  const href = getGoalSetupHref(reveal.goalId);
  const moment = useMissionDoneLayer({ buddy, exitHref: href, track: trackEvent });
  const [pending, startTransition] = useTransition();

  const press = () =>
    startTransition(async () => {
      if (!reveal.planReady) {
        router.push(href);
        return;
      }

      const { data: saved } = await safeAsync(() => markPlanRevealedAction(reveal.goalId));
      moment.play(saved?.onboardingMissions, () => router.push(getRevealHref(reveal.goalId)));
    });

  return (
    <>
      <EnterButton busy={pending} onClick={press}>
        {t("See plan")}
      </EnterButton>
      {moment.layer}
    </>
  );
}
