import "server-only";
import { type Goal } from "@zoonk/db";
import { readExamPicks } from "../../exams/choices/exam-choices";
import { readNotebookSkillIds } from "../../learner/facts/notebook-skills";
import { readSavedPlan } from "../../learner/facts/saved-plan";
import { readLearnerExamBlueprint } from "../../library/exams/read-exam-blueprint";
import { loadExamStructure } from "../../sessions/_utils/exam-structure";
import { type MistakeListInput } from "../contract";
import { type MistakeGoal, mistakesOf, notebookOf } from "./visible-mistake";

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

/** Null means no skill filter. Caller must authorize the learner and scoped goal first. */
export async function getScopeSkillIds({
  goalId,
  skillId,
  userId,
}: Pick<MistakeListInput, "goalId" | "skillId"> & { userId: string }): Promise<string[] | null> {
  return narrowToSkill({
    scopeSkillIds: goalId ? await readNotebookSkillIds(userId, goalId) : null,
    skillId,
  });
}

export function scopedMistakes({
  goal,
  learner,
  skillId,
  skillIds,
}: {
  goal: MistakeGoal | null;
  learner: Parameters<typeof mistakesOf>[0];
  skillId?: string;
  skillIds: readonly string[] | null;
}) {
  if (goal && skillIds && !skillId) {
    return notebookOf(goal, skillIds);
  }

  return { ...mistakesOf(goal ?? learner), ...(skillIds && { skillId: { in: [...skillIds] } }) };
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
