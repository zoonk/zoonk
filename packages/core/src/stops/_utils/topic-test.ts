import "server-only";
import { type Goal } from "@zoonk/db";
import { toListeningExam } from "../../exams/listening/listening-exam";
import { getListeningSkillIds } from "../../exams/listening/listening-skills";
import { readMockStructure } from "../../exams/mocks/_utils/read-mock-structure";
import { isNetScored } from "../../exams/scoring/mock-scoring";
import { getPracticePicks } from "../../library/exams/practice-picks";
import { practicesShortAnswers } from "../../library/exams/short-answers";
import { getGoalField } from "../../library/items/item-field";
import { loadQuestionBank } from "../../library/items/load-question-bank";
import { getSkillAreaShares } from "../../plans/_utils/exam-subject-shares";
import { loadExamFacts } from "../../sessions/_utils/exam-structure";
import { loadPracticeItems } from "../../sessions/_utils/load-practice";
import { getPlanTopics, getPracticeLabels } from "../../sessions/_utils/practice-blocks";
import { getPlanSkillIds } from "../../sessions/_utils/review-skills";
import { PRACTICE_MINUTES_PER_QUESTION, toMinutes } from "../../sessions/block-minutes";
import { type BlockPayload, toBlockPayload } from "../../sessions/block-payload";
import { type PathFacts, type ReadBlueprint } from "./path-facts";

/** The all-topic test's length when the goal has fewer topics; with more, it asks one group on each. */
export const TOPIC_TEST_QUESTIONS = 30;

type TopicTest = { estimatedMinutes: number; payload: BlockPayload };

type TestInput = {
  facts: Pick<PathFacts, "graph" | "items" | "settings" | "timeZone" | "today">;
  goal: Goal;
  now: Date;
  readBlueprint?: ReadBlueprint;
};

export async function loadQuestionFacts({
  facts,
  goal,
  readBlueprint,
}: Pick<TestInput, "facts" | "goal" | "readBlueprint">) {
  const exam = await loadExamFacts(goal, { blueprint: readBlueprint?.(), picks: facts.settings });
  const structure = exam ? readMockStructure(exam) : null;

  const listeningSkillIds = getListeningSkillIds({
    exam: toListeningExam({ ...goal, examBlueprint: exam?.blueprint ?? null }),
    graph: facts.graph,
  });

  return { listeningSkillIds, picks: getPracticePicks({ goal, structure }), structure };
}

/**
 * A free learner's all-topic test: one whole group of questions on every topic of the goal before
 * a second on any, in one sitting, so it counts as a full review. It stands where a mock would, so
 * the ten-question cap doesn't hold it.
 */
export async function buildTopicTest({
  readBlueprint,
  facts,
  goal,
  now,
}: TestInput): Promise<TopicTest | null> {
  const { listeningSkillIds, picks, structure } = await loadQuestionFacts({
    facts,
    goal,
    readBlueprint,
  });

  const items = await loadPracticeItems({
    bank: await loadQuestionBank({ goal, graph: facts.graph }),
    difficultyBias: facts.settings.difficultyBias,
    everySkill: true,
    examBlueprintId: goal.examBlueprintId,
    excludeItemIds: new Set(),
    field: getGoalField(goal.details),
    listeningSkillIds,
    maxMinutes: TOPIC_TEST_QUESTIONS * PRACTICE_MINUTES_PER_QUESTION,
    now,
    picks,
    skillAreaShares: getSkillAreaShares({ graph: facts.graph, structure }),
    skillIds: getPlanSkillIds(facts),
    typed: practicesShortAnswers({ goal, structure }),
    userId: goal.userId,
  });

  if (items.length === 0) {
    return null;
  }

  return {
    estimatedMinutes: toMinutes(items.length * PRACTICE_MINUTES_PER_QUESTION),
    payload: toBlockPayload({
      fullReview: true,
      itemIds: items.map((item) => item.itemId),
      netScored: isNetScored(structure),
      skillIds: [...new Set(items.map((item) => item.skillId))],
      ...getPracticeLabels({ items, topics: getPlanTopics({ goal, graph: facts.graph }) }),
    }),
  };
}
