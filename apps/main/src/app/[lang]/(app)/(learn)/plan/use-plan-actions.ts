"use client";

import { useRouter } from "@/i18n/navigation";
import { getGoalBasesAdvice } from "@/lib/goals/goal-bases-advice";
import { type PlanActions } from "@zoonk/learn/journey/journey-screen";
import { useHearMissions } from "@zoonk/learn/missions/mission-done-context";
import { currentVisit } from "@zoonk/utils/page-visit";
import {
  addBackToPlanAction,
  changePlanAction,
  chooseExamOptionAction,
  choosePlanToolsAction,
  decidePlanAction,
  previewPlanChangeAction,
} from "./journey-actions";

export function usePlanActions(goalId: string): PlanActions {
  const router = useRouter();
  const hear = useHearMissions();

  return {
    addBack: (key) => hear(addBackToPlanAction(goalId, key)),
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
    chooseTools: async (input) => {
      const here = currentVisit();
      const chosen = await hear(choosePlanToolsAction(goalId, input));

      if (chosen && "change" in chosen && here()) {
        router.refresh();
      }

      return chosen;
    },
    decide: decidePlanAction.bind(null, goalId),
    preview: previewPlanChangeAction.bind(null, goalId),
  };
}
