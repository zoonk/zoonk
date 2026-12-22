"use client";

import { getCarryingPaste } from "@zoonk/learn/onboarding/entry/carried-material";
import { GoalBox } from "@zoonk/learn/onboarding/entry/goal-box";
import { GoalFieldSubmit, useGoalFieldAction } from "@zoonk/learn/onboarding/entry/goal-field";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { useSendGoal } from "@zoonk/learner-web/lib/goals/use-send-goal";
import { useExtracted } from "next-intl";

/** "Build my plan" is the learner's own press, so it starts reading their words at once. */
export function PlanGoalStart() {
  const t = useExtracted();
  const sendGoal = useSendGoal();
  const goal = useGoalFieldAction({ onSend: sendGoal });
  const router = useRouter();

  return (
    <GoalBox goal={goal} onPaste={getCarryingPaste(() => router.push("/start"))}>
      <GoalFieldSubmit>{t("Build my plan")}</GoalFieldSubmit>
    </GoalBox>
  );
}
