import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { toListeningExam } from "../../exams/listening/listening-exam";
import { getListeningSkillIds } from "../../exams/listening/listening-skills";
import { readMockStructure } from "../../exams/mocks/_utils/read-mock-structure";
import { isNetScored } from "../../exams/scoring/mock-scoring";
import { getPracticePicks } from "../../library/exams/practice-picks";
import { practicesShortAnswers } from "../../library/exams/short-answers";
import { getGoalField } from "../../library/items/item-field";
import { getSkillAreaShares } from "../../plans/_utils/exam-subject-shares";
import { type PathItem } from "../../plans/path/path-items";
import { loadExamFacts } from "../../sessions/_utils/exam-structure";
import { loadPracticeItems } from "../../sessions/_utils/load-practice";
import { getReviewHorizon, loadReviewCapsules } from "../../sessions/_utils/load-review-capsules";
import { getPlanTopics, getPracticeLabels } from "../../sessions/_utils/practice-blocks";
import { getPlanSkillIds, getSkippedSkillIds } from "../../sessions/_utils/review-skills";
import { PRACTICE_MINUTES_PER_QUESTION, toMinutes } from "../../sessions/block-minutes";
import { type BlockPayload, toBlockPayload } from "../../sessions/block-payload";
import { QUESTION_CAP, takeWholeGroups } from "../../sessions/question-cap";
import { type ReadSetBlueprint, type SetFacts } from "./set-facts";
import { getSetPracticeQuestions } from "./set-practice-rules";

/** The all-topic test's length when the goal has fewer topics; with more, it asks one group on each. */
const TOPIC_TEST_QUESTIONS = 30;

export type PracticeBlock = { estimatedMinutes: number; payload: BlockPayload };

type PracticeInput = {
  facts: Pick<SetFacts, "graph" | "items" | "practice" | "settings" | "timeZone" | "today">;
  goal: Goal;
  now: Date;
  readBlueprint?: ReadSetBlueprint;
};

export async function loadQuestionFacts({
  facts,
  goal,
  readBlueprint,
}: Pick<PracticeInput, "facts" | "goal" | "readBlueprint">) {
  const exam = await loadExamFacts(goal, { blueprint: readBlueprint?.(), picks: facts.settings });
  const structure = exam ? readMockStructure(exam) : null;

  const listeningSkillIds = getListeningSkillIds({
    exam: toListeningExam({ ...goal, examBlueprint: exam?.blueprint ?? null }),
    graph: facts.graph,
  });

  return { listeningSkillIds, picks: getPracticePicks({ goal, structure }), structure };
}

function toPlanLessons(items: readonly PathItem[]) {
  return items.flatMap(({ lessonId, skillId, status, title }) =>
    lessonId ? [{ lessonId, skillId, status, titleSnapshot: title }] : [],
  );
}

async function loadQuestions({
  everySkill = false,
  facts,
  goal,
  now,
  readBlueprint,
  questions,
  skillIds,
}: PracticeInput & { everySkill?: boolean; questions: number; skillIds: readonly string[] }) {
  const { listeningSkillIds, picks, structure } = await loadQuestionFacts({
    facts,
    goal,
    readBlueprint,
  });

  const items = await loadPracticeItems({
    difficultyBias: facts.settings.difficultyBias,
    everySkill,
    examBlueprintId: goal.examBlueprintId,
    excludeItemIds: new Set(),
    field: getGoalField(goal.details),
    includeUnstudied: true,
    listeningSkillIds,
    maxMinutes: questions * PRACTICE_MINUTES_PER_QUESTION,
    now,
    picks,
    skillAreaShares: getSkillAreaShares({ graph: facts.graph, structure }),
    skillIds,
    typed: practicesShortAnswers({ goal, structure }),
    userId: goal.userId,
  });

  return { items, listeningSkillIds, picks, structure };
}

/**
 * A set's practice: about six questions on what the set taught (ten with more practice), opening with one capsule of a
 * skill due for review when one is due. It holds ten questions at most, every group whole, and is
 * kept as built once its stop starts. Null when the set's lessons have no question to ask.
 */
export async function buildSetPractice({
  facts,
  goal,
  now,
  readBlueprint,
  skillIds,
}: PracticeInput & { skillIds: readonly string[] }): Promise<PracticeBlock | null> {
  const skipped = getSkippedSkillIds(facts);

  const { items, listeningSkillIds, picks, structure } = await loadQuestions({
    facts,
    goal,
    now,
    questions: getSetPracticeQuestions(facts.practice),
    readBlueprint,
    skillIds: skillIds.filter((id) => !skipped.has(id)),
  });

  if (items.length === 0) {
    return null;
  }

  const asked = new Set(items.map((item) => item.itemId));
  const { timeZone, today } = facts;

  const [due] = await loadReviewCapsules({
    cap: 1,
    examBlueprintId: goal.examBlueprintId,
    field: getGoalField(goal.details),
    horizon: getReviewHorizon({ localDate: today, timeZone }),
    listeningSkillIds,
    netScoring: isNetScored(structure),
    picks,
    planLessons: toPlanLessons(facts.items),
    reserved: asked,
    skillIds: getPlanSkillIds(facts).filter((id) => !skillIds.includes(id)),
    userId: goal.userId,
  });

  const [capsule] = due
    ? takeWholeGroups({ cap: QUESTION_CAP - items.length, groups: [due.itemIds.map(() => due)] })
    : [];

  const capsules = capsule?.[0] ? [capsule[0]] : [];
  const questions = items.length + capsules.reduce((sum, taken) => sum + taken.itemIds.length, 0);

  return {
    estimatedMinutes: toMinutes(questions * PRACTICE_MINUTES_PER_QUESTION),
    payload: toBlockPayload({
      capsules,
      itemIds: items.map((item) => item.itemId),
      netScored: isNetScored(structure),
      skillIds: [...new Set(items.map((item) => item.skillId))],
      ...getPracticeLabels({ items, topics: getPlanTopics({ goal, graph: facts.graph }) }),
    }),
  };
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
}: PracticeInput): Promise<PracticeBlock | null> {
  const skillIds = getPlanSkillIds(facts);

  const { items, structure } = await loadQuestions({
    everySkill: true,
    facts,
    goal,
    now,
    questions: TOPIC_TEST_QUESTIONS,
    readBlueprint,
    skillIds,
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

/** The skills a set's lessons teach, for its practice and for the Trickster. */
export async function loadLessonSkillIds(lessonIds: readonly string[]): Promise<string[]> {
  const rows =
    lessonIds.length > 0
      ? await prisma.lessonSkill.findMany({
          orderBy: { createdAt: "asc" },
          select: { skillId: true },
          where: { lessonId: { in: [...lessonIds] } },
        })
      : [];

  return [...new Set(rows.map((row) => row.skillId))];
}
