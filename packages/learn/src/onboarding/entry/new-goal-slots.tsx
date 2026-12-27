"use client";

import { useExtracted } from "next-intl";
import { GoalSlots, useHeldGoals } from "../../shell/goal-slots";

/** The learner's goals beside the new one there's no room for. */
export function NewGoalSlots() {
  const t = useExtracted();
  const goals = useHeldGoals();

  return (
    <GoalSlots
      goals={goals}
      waiting={{
        label: t({
          description:
            "Under the dashed slot of the goal or course the learner tried to start, beside the goals that fill every slot.",
          message: "New goal",
        }),
      }}
    />
  );
}
