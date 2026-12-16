"use client";

import { answerPlanChangeAction } from "@/app/[lang]/(app)/(learn)/plan/journey-actions";
import { useRouter } from "@/i18n/navigation";
import { type TutorCardActions } from "@zoonk/learn/conversation/tutor-cards";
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
