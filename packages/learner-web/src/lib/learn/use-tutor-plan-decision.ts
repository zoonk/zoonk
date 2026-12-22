"use client";

import { type TutorCardActions } from "@zoonk/learn/conversation/tutor-cards";
import { useCallback } from "react";
import { useRouter } from "../../i18n/navigation";
import { answerPlanChangeAction } from "../../plan/journey-actions";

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
