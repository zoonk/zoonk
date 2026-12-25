import "server-only";
import { type Filter, type Goal, type Mistake } from "@zoonk/db";
import { readExamPicks } from "../../exams/choices/exam-choices";
import { readNotebookSkillIds } from "../../learner/facts/notebook-skills";
import { readSavedPlan } from "../../learner/facts/saved-plan";
import { readLearnerExamBlueprint } from "../../library/exams/read-exam-blueprint";
import { loadExamStructure } from "../../sessions/_utils/exam-structure";
import { type MistakeListInput } from "../contract";
import { type MistakeGoal, mistakesOf, notebookOf } from "./visible-mistake";

/** Null means no skill filter. Caller must authorize the learner and scoped goal first. */
export async function getScopeSkillIds({
  goalId,
  userId,
}: Pick<MistakeListInput, "goalId"> & { userId: string }): Promise<string[] | null> {
  return goalId ? readNotebookSkillIds(userId, goalId) : null;
}

/** What a client groups and practices by, as `skillId`: a call's mistakes are on no skill, so the call is their topic. */
export function getTopicId({
  conversationId,
  skillId,
}: Pick<Mistake, "conversationId" | "skillId">): string | null {
  return skillId ?? conversationId;
}

export function scopedMistakes({
  goal,
  learner,
  skillIds,
  topicId,
}: {
  goal: MistakeGoal | null;
  learner: Parameters<typeof mistakesOf>[0];
  skillIds: readonly string[] | null;
  topicId: string | undefined;
}) {
  const { AND = [], userId } =
    goal && skillIds ? notebookOf(goal, skillIds) : mistakesOf(goal ?? learner);

  const topic = topicId ? [{ OR: [{ skillId: topicId }, { conversationId: topicId }] }] : [];
  const conditions = [...AND, ...topic];

  return { ...(conditions.length > 0 && { AND: conditions }), userId } satisfies Filter<"mistakes">;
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
