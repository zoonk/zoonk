"use client";

import { type TutorCardActions } from "@zoonk/learn/conversation/tutor-cards";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { answerPlanChangeAction } from "@zoonk/learner-web/plan/journey-actions";
import { useCallback } from "react";

export function useTutorPlanDecision(goalId: string): TutorCardActions["decide"] {
  const router = useRouter();

  return useCallback(
    async (answer) => {
      const answered = await answerPlanChangeAction(goalId, answer);

      if (answered && answered.status !== "proposed") {
        router.refresh();
      }

      return answered;
    },
    [goalId, router],
  );
}
