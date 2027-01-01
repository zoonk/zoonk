"use client";

import { useHearMissions } from "@zoonk/learn/missions/mission-done-context";
import { type PlanActions } from "@zoonk/learn/plan/plan-context";
import { currentVisit } from "@zoonk/utils/page-visit";
import { useRouter } from "../i18n/navigation";
import { getGoalBasesAdvice } from "../lib/goals/goal-bases-advice";
import {
  addBackToPlanAction,
  changePlanAction,
  chooseExamOptionAction,
  decidePlanAction,
  previewPlanChangeAction,
} from "./plan-actions";

export function usePlanActions(goalId: string): PlanActions {
  const router = useRouter();
  const hear = useHearMissions();

  return {
    addBack: (key) => hear(addBackToPlanAction(goalId, { key })),
    adviseOnBases: () => getGoalBasesAdvice(goalId),
    change: async (operations) => {
      const here = currentVisit();
      const reply = await hear(changePlanAction(goalId, operations));

      // A choice another device already made saves nothing, so no read expires: this page reads
      // the plan again itself.
      if (reply?.status === "unchanged" && here()) {
        router.refresh();
      }

      return reply;
    },
    chooseExamOption: (input) => hear(chooseExamOptionAction(goalId, input)),
    decide: decidePlanAction.bind(null, goalId),
    preview: previewPlanChangeAction.bind(null, goalId),
  };
}
