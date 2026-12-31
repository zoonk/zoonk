import "server-only";
import { type Goal } from "@zoonk/db";
import { loadGoalPlan } from "../../learner/_utils/goal-skill-graph";
import { markPlanItemsTestedOut } from "../../learner/_utils/known-skills";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { loadUntaughtAnswers } from "../../plans/_utils/untaught-answers";
import { isProven } from "../../plans/path/exam-knowledge";
import { type PathFacts } from "./path-facts";
import { type StopTarget } from "./stop-target";

/**
 * Takes the lessons left on a lesson's topic off the plan, as known, when the learner's own answers
 * prove it. They're read again, since a miss may have come after the screen that offered this.
 * False leaves the plan as it is.
 */
export async function skipKnownTopic({
  facts,
  goal,
  now,
  target,
  timeZone,
}: {
  facts: PathFacts;
  goal: Goal;
  now: Date;
  target: StopTarget;
  timeZone?: string;
}): Promise<boolean> {
  const skillId = target.kind === "path" && !target.active ? target.item.skillId : null;

  if (goal.kind !== "exam" || !skillId) {
    return false;
  }

  const [answers, plan] = await Promise.all([
    loadUntaughtAnswers({ items: facts.items, skillIds: [skillId], userId: goal.userId }),
    loadGoalPlan(goal.id),
  ]);

  if (!isProven(answers)) {
    return false;
  }

  const { planItemIds } = await markPlanItemsTestedOut({
    goalId: goal.id,
    items: plan.items,
    knownSkillIds: new Set([skillId]),
    testedOutAt: now,
    timeZone: getAnswerTimeZone({ goal, timeZone }),
  });

  return planItemIds.length > 0;
}
