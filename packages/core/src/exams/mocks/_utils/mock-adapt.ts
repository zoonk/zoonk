import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { type GoalPlan, loadGoalPlan } from "../../../learner/_utils/goal-skill-graph";
import { getWritingSkillIds } from "../../../learner/writing-skills";
import {
  type LearnerExamBlueprint,
  readLearnerExamContent,
} from "../../../library/exams/words/learner-exam";
import { countLessons } from "../../../plans/_utils/stand-in-lessons";
import { parsePlanGraph, parsePlanSettings } from "../../../plans/path/plan-state";
import { findSkippableItems, getAcedSkillIds } from "../mock-adapt-rules";
import { type MockResult } from "../mock-contract";
import { type MockAdaptView } from "../mock-view-contract";

export type MockPlanOffers = { aced: Set<string>; plan: GoalPlan; view: MockAdaptView };

export async function loadMockPlanOffers({
  blueprint,
  goal,
  result,
}: {
  blueprint: LearnerExamBlueprint | null;
  goal: Goal | null;
  result: MockResult | null;
}): Promise<MockPlanOffers | null> {
  if (!goal || goal.status !== "active" || !result) {
    return null;
  }

  const [plan, row] = await Promise.all([
    loadGoalPlan(goal.id),
    prisma.orm.public.Plan.where({ goalId: goal.id }).select("graph", "settings").first(),
  ]);

  if (!row) {
    return null;
  }

  const graph = parsePlanGraph(row.graph);
  const { writtenSkillIds } = parsePlanSettings(row.settings);

  const written = writtenSkillIds
    ? new Set(writtenSkillIds)
    : getWritingSkillIds({
        graph,
        structure: blueprint ? readLearnerExamContent(blueprint).structure : null,
      });

  const aced = getAcedSkillIds({ items: plan.items, result }).difference(written);
  const skippable = findSkippableItems({ aced, items: plan.items });

  const topics = result.topics
    .filter((topic) => skippable.some((item) => item.skillIds.includes(topic.skillId)))
    .map((topic) => topic.name);

  if (skippable.length === 0) {
    return null;
  }

  const skippedItems = await prisma.orm.public.PlanItem.where((planItem) =>
    planItem.id.in(skippable.map((item) => item.id)),
  ).all();

  return { aced, plan, view: { skip: { lessons: countLessons(skippedItems), topics } } };
}
