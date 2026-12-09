"use client";

import { useRouter } from "@/i18n/navigation";
import { useSendGoal } from "@/lib/goals/use-send-goal";
import { getCarryingPaste } from "@zoonk/learn/onboarding/entry/carried-material";
import { GoalBox } from "@zoonk/learn/onboarding/entry/goal-box";
import { GoalFieldSubmit, useGoalFieldAction } from "@zoonk/learn/onboarding/entry/goal-field";
import { useExtracted } from "next-intl";

/** "Build my plan" is the learner's own press, so it starts reading their words at once. */
export function PlanGoalStart() {
  const t = useExtracted();
  const sendGoal = useSendGoal();
  const goal = useGoalFieldAction({ onSend: sendGoal });
  const router = useRouter();

  return (
    <GoalBox
      goal={goal}
      onPaste={getCarryingPaste({ field: goal.field.ref, onCarried: () => router.push("/start") })}
    >
      <GoalFieldSubmit>{t("Build my plan")}</GoalFieldSubmit>
    </GoalBox>
  );
}
