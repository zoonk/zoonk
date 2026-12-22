"use client";

import {
  getLearnerGeneration,
  mergeLearnerSummary,
} from "@zoonk/learner-web/lib/learner/learner-store";
import { answerHere, stayingHere } from "@zoonk/learner-web/lib/session/tap-answer";
import { pauseGoalAction } from "./pause-goal-action";

/** Resolves to whether the goal paused while the learner stayed; the frame then has one goal fewer. */
export async function pauseGoal(goalId: string): Promise<boolean> {
  const generation = getLearnerGeneration();
  const answered = await answerHere(pauseGoalAction(goalId), stayingHere());

  if (typeof answered === "string") {
    return false;
  }

  mergeLearnerSummary({ generation, summary: answered.answer });
  return answered.answer !== null;
}
