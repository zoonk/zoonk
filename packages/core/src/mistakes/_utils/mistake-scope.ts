import "server-only";
import { type Goal } from "@zoonk/db";
import { readExamPicks } from "../../exams/choices/exam-choices";
import { getMistakeSkillIds } from "../../learner/_utils/goal-skill-graph";
import { readGoalPlan } from "../../learner/_utils/read-goal-plan";
import { readSavedPlan } from "../../learner/facts/saved-plan";
import { readLearnerExamBlueprint } from "../../library/exams/read-exam-blueprint";
import { loadExamStructure } from "../../sessions/_utils/exam-structure";
import { type MistakeListInput } from "../contract";

/** A skill outside the goal's scope narrows to nothing. Null means no skill filter. */
export function narrowToSkill({
  scopeSkillIds,
  skillId,
}: {
  scopeSkillIds: string[] | null;
  skillId: string | undefined;
}): string[] | null {
  if (!skillId) {
    return scopeSkillIds;
  }

  return !scopeSkillIds || scopeSkillIds.includes(skillId) ? [skillId] : [];
}

/** Null means no skill filter. */
export async function getScopeSkillIds(
  input: Pick<MistakeListInput, "goalId" | "skillId">,
): Promise<string[] | null> {
  const plan = input.goalId ? await readGoalPlan(input.goalId) : null;

  return narrowToSkill({
    scopeSkillIds: plan && getMistakeSkillIds(plan.skills),
    skillId: input.skillId,
  });
}

export async function readMistakeStructure(goal: Goal | null) {
  if (!goal?.examBlueprintId) {
    return null;
  }

  const [blueprint, plan] = await Promise.all([
    readLearnerExamBlueprint({ blueprintId: goal.examBlueprintId, language: goal.language }),
    readSavedPlan(goal.userId, goal.id),
  ]);

  return loadExamStructure(goal, { blueprint, picks: readExamPicks(plan?.settings) });
}
