import "server-only";
import { type Goal, db } from "@zoonk/db";
import { type GoalPlan, loadGoalPlan } from "../../../learner/_utils/goal-skill-graph";
import { getPlacementGuessRate } from "../../../learner/_utils/placement-guess-rate";
import { getWritingSkillIds } from "../../../learner/writing-skills";
import {
  type LearnerExamBlueprint,
  readLearnerExamContent,
} from "../../../library/exams/words/learner-exam";
import { loadTopicEvidence } from "../../../plans/_utils/untaught-answers";
import { parsePlanGraph, parsePlanSettings } from "../../../plans/path/plan-state";
import {
  type TopicChances,
  findSkippableItems,
  getAcedSkillIds,
  listPerfectTopics,
  sumLessons,
} from "../mock-adapt-rules";
import { type MockConditions, type MockResult } from "../mock-contract";
import { type MockAdaptView } from "../mock-view-contract";
import { getAskedItemIds } from "./mock-sections";

export type MockPlanOffers = { aced: Set<string>; plan: GoalPlan; view: MockAdaptView };

async function loadTopicChances({
  conditions,
  skillIds,
}: {
  conditions: MockConditions;
  skillIds: readonly string[];
}): Promise<TopicChances> {
  const items = await db.query.items.findMany({
    columns: { content: true, format: true, skillId: true },
    where: {
      id: { in: getAskedItemIds(conditions).map(({ itemId }) => itemId) },
      skillId: { in: [...skillIds] },
    },
  });

  return new Map(
    [...Map.groupBy(items, (item) => item.skillId)].map(([skillId, own]) => [
      skillId,
      own.map((item) => getPlacementGuessRate(item)),
    ]),
  );
}

/** An old mock's page can be opened any day, so a topic missed since it isn't offered from it. */
export async function loadMockPlanOffers({
  blueprint,
  conditions,
  finishedAt,
  goal,
  result,
}: {
  blueprint: LearnerExamBlueprint | null;
  conditions: MockConditions;
  /** Null while the paper is being handed in. */
  finishedAt: Date | null;
  goal: Goal | null;
  result: MockResult | null;
}): Promise<MockPlanOffers | null> {
  const perfect = result ? listPerfectTopics(result).map((topic) => topic.skillId) : [];

  if (!goal || goal.status !== "active" || !result || perfect.length === 0) {
    return null;
  }

  const [chances, { missedAt }, plan, row] = await Promise.all([
    loadTopicChances({ conditions, skillIds: perfect }),
    loadTopicEvidence({ items: [], skillIds: perfect, userId: goal.userId }),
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

  const missedSince = new Set(
    [...missedAt].flatMap(([skillId, at]) => (finishedAt && at > finishedAt ? [skillId] : [])),
  );

  const aced = getAcedSkillIds({ chances, items: plan.items, result })
    .difference(written)
    .difference(missedSince);

  const skippable = findSkippableItems({ aced, items: plan.items });

  const topics = result.topics
    .filter((topic) => skippable.some((item) => item.skillIds.includes(topic.skillId)))
    .map((topic) => topic.name);

  if (skippable.length === 0) {
    return null;
  }

  return { aced, plan, view: { skip: { lessons: sumLessons(skippable), topics } } };
}
