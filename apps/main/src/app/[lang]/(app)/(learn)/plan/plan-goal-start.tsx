"use client";

import { useSendGoal } from "@/lib/goals/use-send-goal";
import { GoalBox } from "@zoonk/learn/onboarding/entry/goal-box";
import { GoalFieldSubmit, useGoalFieldAction } from "@zoonk/learn/onboarding/entry/goal-field";
import { useExtracted } from "next-intl";

/** "Build my plan" is the learner's own press, so it starts reading their words at once. */
export function PlanGoalStart() {
  const t = useExtracted();
  const sendGoal = useSendGoal();
  const goal = useGoalFieldAction({ onSend: sendGoal });

  return (
    <GoalBox goal={goal}>
      <GoalFieldSubmit>{t("Build my plan")}</GoalFieldSubmit>
    </GoalBox>
  );
}
