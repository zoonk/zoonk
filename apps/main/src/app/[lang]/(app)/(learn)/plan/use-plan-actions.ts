"use client";

import { useRouter } from "@/i18n/navigation";
import { getGoalBasesAdvice } from "@/lib/goals/goal-bases-advice";
import { type PlanActions } from "@zoonk/learn/journey/journey-screen";
import { currentVisit } from "@zoonk/utils/page-visit";
import {
  addBackToPlanAction,
  changePlanAction,
  chooseExamOptionAction,
  decidePlanAction,
  previewPlanChangeAction,
} from "./journey-actions";

export function usePlanActions(goalId: string): PlanActions {
  const router = useRouter();

  return {
    addBack: addBackToPlanAction.bind(null, goalId),
    adviseOnBases: () => getGoalBasesAdvice(goalId),
    change: async (operations) => {
      const here = currentVisit();
      const reply = await changePlanAction(goalId, operations);

      // A choice another device already made saves nothing, so no read expires: this page reads
      // the plan again itself.
      if (reply?.status === "unchanged" && here()) {
        router.refresh();
      }

      return reply;
    },
    chooseExamOption: chooseExamOptionAction.bind(null, goalId),
    decide: decidePlanAction.bind(null, goalId),
    preview: previewPlanChangeAction.bind(null, goalId),
  };
}
