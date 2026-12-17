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
import { readPracticeAmount } from "../../plans/path/study-choices";
import { loadExamFacts } from "../../sessions/_utils/exam-structure";
import { loadPracticeItems } from "../../sessions/_utils/load-practice";
import { getReviewHorizon, loadReviewCapsules } from "../../sessions/_utils/load-review-capsules";
import { getPlanTopics, getPracticeLabels } from "../../sessions/_utils/practice-blocks";
import { getPlanSkillIds } from "../../sessions/_utils/review-skills";
import { PRACTICE_MINUTES_PER_QUESTION, toMinutes } from "../../sessions/block-minutes";
import { type BlockPayload, toBlockPayload } from "../../sessions/block-payload";
import { QUESTION_CAP, takeWholeGroups } from "../../sessions/question-cap";
import { type PathFacts, type ReadBlueprint } from "./path-facts";

const BLOCK_PRACTICE_QUESTIONS = 6;

/** A block's practice asks about six questions, and as many as a practice holds with more practice. */
export function getBlockPracticeQuestions(facts: Pick<PathFacts, "settings" | "today">): number {
  return readPracticeAmount(facts) === "more" ? QUESTION_CAP : BLOCK_PRACTICE_QUESTIONS;
}

/** The all-topic test's length when the goal has fewer topics; with more, it asks one group on each. */
export const TOPIC_TEST_QUESTIONS = 30;

export type PracticeBlock = { estimatedMinutes: number; payload: BlockPayload };

type PracticeInput = {
  facts: Pick<PathFacts, "graph" | "items" | "settings" | "timeZone" | "today">;
  goal: Goal;
  now: Date;
  readBlueprint?: ReadBlueprint;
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
  closesBlock = false,
  excludeItemIds = new Set(),
  facts,
  goal,
  now,
  readBlueprint,
  questions,
  skillIds,
}: PracticeInput & {
  closesBlock?: boolean;
  everySkill?: boolean;
  excludeItemIds?: ReadonlySet<string>;
  questions: number;
  skillIds: readonly string[];
}) {
  const { listeningSkillIds, picks, structure } = await loadQuestionFacts({
    facts,
    goal,
    readBlueprint,
  });

  const items = await loadPracticeItems({
    closesBlock,
    difficultyBias: facts.settings.difficultyBias,
    everySkill,
    examBlueprintId: goal.examBlueprintId,
    excludeItemIds,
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

/** A day's record takes one answer per question outside lessons, so a later block that day can't ask these again. */
async function loadAnsweredToday({
  facts,
  goal,
}: Pick<PracticeInput, "facts" | "goal">): Promise<Set<string>> {
  const answers = await prisma.attempt.findMany({
    distinct: ["itemId"],
    select: { itemId: true },
    where: {
      fromLesson: false,
      itemId: { not: null },
      studySession: { goalId: goal.id, localDate: facts.today, userId: goal.userId },
      userId: goal.userId,
    },
  });

  return new Set(answers.flatMap(({ itemId }) => itemId ?? []));
}

/**
 * A block's practice: about six questions on what the block taught (ten with more practice), opening with one capsule of a
 * skill due for review when one is due. Questions not answered in the last day come first, and the
 * lessons' own, answered minutes ago, fill the room left. It holds ten questions at most, every
 * group whole, and is kept as built once its stop starts. Null when the skills have no question.
 */
export async function buildBlockPractice({
  facts,
  goal,
  now,
  readBlueprint,
  skillIds,
}: PracticeInput & { skillIds: readonly string[] }): Promise<PracticeBlock | null> {
  const { items, listeningSkillIds, picks, structure } = await loadQuestions({
    closesBlock: true,
    excludeItemIds: await loadAnsweredToday({ facts, goal }),
    facts,
    goal,
    now,
    questions: getBlockPracticeQuestions(facts),
    readBlueprint,
    skillIds,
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
