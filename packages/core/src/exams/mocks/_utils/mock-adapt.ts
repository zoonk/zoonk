import "server-only";
import { type Goal, db } from "@zoonk/db";
import { type GoalPlan, loadGoalPlan } from "../../../learner/_utils/goal-skill-graph";
import { getPlacementGuessRate } from "../../../learner/_utils/placement-guess-rate";
import { getWritingSkillIds } from "../../../learner/writing-skills";
import {
  type LearnerExamBlueprint,
  readLearnerExamContent,
} from "../../../library/exams/words/learner-exam";
import { countLessons } from "../../../plans/_utils/stand-in-lessons";
import { parsePlanGraph, parsePlanSettings } from "../../../plans/path/plan-state";
import {
  type TopicChances,
  findSkippableItems,
  getAcedSkillIds,
  listPerfectTopics,
} from "../mock-adapt-rules";
import { type MockConditions, type MockResult } from "../mock-contract";
import { type MockAdaptView } from "../mock-view-contract";
import { getAskedItemIds } from "./mock-sections";

export type MockPlanOffers = { aced: Set<string>; plan: GoalPlan; view: MockAdaptView };

async function loadTopicChances({
  conditions,
  result,
}: {
  conditions: MockConditions;
  result: MockResult;
}): Promise<TopicChances> {
  const skillIds = listPerfectTopics(result).map((topic) => topic.skillId);

  if (skillIds.length === 0) {
    return new Map();
  }

  const items = await db.query.items.findMany({
    columns: { content: true, format: true, skillId: true },
    where: {
      id: { in: getAskedItemIds(conditions).map(({ itemId }) => itemId) },
      skillId: { in: skillIds },
    },
  });

  return new Map(
    [...Map.groupBy(items, (item) => item.skillId)].map(([skillId, own]) => [
      skillId,
      own.map((item) => getPlacementGuessRate(item)),
    ]),
  );
}

export async function loadMockPlanOffers({
  blueprint,
  conditions,
  goal,
  result,
}: {
  blueprint: LearnerExamBlueprint | null;
  conditions: MockConditions;
  goal: Goal | null;
  result: MockResult | null;
}): Promise<MockPlanOffers | null> {
  if (!goal || goal.status !== "active" || !result) {
    return null;
  }

  const [chances, plan, row] = await Promise.all([
    loadTopicChances({ conditions, result }),
    loadGoalPlan(goal.id),
    db.query.plans.findFirst({
      columns: { graph: true, settings: true },
      where: { goalId: goal.id },
    }),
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

  const aced = getAcedSkillIds({ chances, items: plan.items, result }).difference(written);
  const skippable = findSkippableItems({ aced, items: plan.items });

  const topics = result.topics
    .filter((topic) => skippable.some((item) => item.skillIds.includes(topic.skillId)))
    .map((topic) => topic.name);

  if (skippable.length === 0) {
    return null;
  }

  const skippedItems = await db.query.planItems.findMany({
    where: { id: { in: skippable.map((item) => item.id) } },
  });

  return { aced, plan, view: { skip: { lessons: countLessons(skippedItems), topics } } };
}
