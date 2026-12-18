"use client";

import { markPlanRevealedAction } from "@/app/[lang]/(app)/(onboarding)/start/plan-reveal-action";
import { useRouter } from "@/i18n/navigation";
import { getGoalSetupHref } from "@/lib/public/public-hrefs";
import { trackEvent } from "@zoonk/core/analytics/client";
import { type LibraryLessonCompletion } from "@zoonk/core/lesson-player/contract";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { type LearnBuddy } from "@zoonk/learn/buddies/use-buddy-name";
import { useMissionDoneLayer } from "@zoonk/learn/missions/mission-done-layer";
import { useExtracted } from "next-intl";
import { useTransition } from "react";

/**
 * Lesson 1's See plan: the press counts "See your plan", so a mission it finished plays its moment
 * before the plan opens. A plan still being built opens on its wait, where See plan counts.
 */
export function SeePlanPress({
  buddy,
  reveal,
}: {
  buddy: LearnBuddy | null;
  reveal: NonNullable<LibraryLessonCompletion["planReveal"]>;
}) {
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

      const saved = await markPlanRevealedAction(reveal.goalId);
      moment.play(saved?.onboardingMissions, () => router.push(href));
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
