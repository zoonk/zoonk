"use client";

import { type GoalStatusControl } from "@zoonk/learn/journey/journey-screen";
import { useState } from "react";
import { renameGoalAction, setGoalStatusAction } from "../frame/goal-status-action";
import { LearnGoalMenu } from "../frame/learn-goal-menu";
import { useRouter } from "../i18n/navigation";
import { answerHere, openingHere, stayingHere } from "../lib/session/tap-answer";

export function useGoalStatus({
  goalId,
  status,
}: {
  goalId: string;
  status: GoalStatusControl["status"];
}): GoalStatusControl {
  const router = useRouter();
  const [limited, setLimited] = useState(false);

  return {
    activeGoals: <LearnGoalMenu activeOnly />,
    limited,
    onRename: (displayName) => renameGoalAction(goalId, displayName),
    onSetStatus: async (next) => {
      const here = next === "archived" ? openingHere() : stayingHere();
      const answered = await answerHere(setGoalStatusAction(goalId, next), here);

      if (typeof answered === "string") {
        return answered === "left" ? null : "failed";
      }

      const outcome = answered.answer;

      if (next === "active") {
        setLimited(outcome === "limitReached");
      }

      if (outcome === "saved" && next === "archived") {
        router.push("/today");
      } else if (outcome === "saved") {
        router.refresh();
      }

      return outcome;
    },
    status,
  };
}
