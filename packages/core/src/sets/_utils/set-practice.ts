import "server-only";
import { type Goal, prisma } from "@zoonk/db";
import { isNetScored } from "../../checkpoints/weekly-challenge-rules";
import { loadListeningSkillIds } from "../../exams/listening/listening-skills";
import { getPracticePicks } from "../../library/exams/practice-picks";
import { practicesShortAnswers } from "../../library/exams/short-answers";
import { getGoalField } from "../../library/items/item-field";
import { getSkillAreaShares } from "../../plans/_utils/exam-subject-shares";
import { type PathItem } from "../../plans/path/path-items";
import { loadExamStructure } from "../../sessions/_utils/exam-structure";
import { loadPracticeItems } from "../../sessions/_utils/load-practice";
import { getReviewHorizon, loadReviewCapsules } from "../../sessions/_utils/load-review-capsules";
import { getPlanTopics, getPracticeLabels } from "../../sessions/_utils/practice-blocks";
import { PRACTICE_MINUTES_PER_QUESTION, toMinutes } from "../../sessions/block-minutes";
import { type BlockPayload, toBlockPayload } from "../../sessions/block-payload";
import { QUESTION_CAP, takeWholeGroups } from "../../sessions/question-cap";
import { type SetFacts } from "./set-facts";
import { SET_PRACTICE_QUESTIONS } from "./set-practice-rules";

/** As many as a full review asks, so the test reaches every topic in one sitting. */
const TOPIC_TEST_QUESTIONS = 30;

export type PracticeBlock = { estimatedMinutes: number; payload: BlockPayload };

type PracticeInput = {
  facts: Pick<SetFacts, "graph" | "items" | "settings" | "timeZone" | "today">;
  goal: Goal;
  now: Date;
};

async function loadQuestionFacts(goal: Goal) {
  const [structure, listeningSkillIds] = await Promise.all([
    loadExamStructure(goal),
    loadListeningSkillIds(goal.id),
  ]);

  return { listeningSkillIds, picks: getPracticePicks({ goal, structure }), structure };
}

function toPlanLessons(items: readonly PathItem[]) {
  return items.flatMap(({ lessonId, skillId, status, title }) =>
    lessonId ? [{ lessonId, skillId, status, titleSnapshot: title }] : [],
  );
}

/**
 * The questions of a practice on `skillIds`, weakest first, with every set of questions asked
 * whole. `everySkill` asks about every topic, studied or not, as an all-topic test does.
 */
async function loadQuestions({
  everySkill = false,
  facts,
  goal,
  now,
  questions,
  skillIds,
}: PracticeInput & { everySkill?: boolean; questions: number; skillIds: readonly string[] }) {
  const { listeningSkillIds, picks, structure } = await loadQuestionFacts(goal);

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
 * A set's practice: about six questions on what the set taught, opening with one capsule of a
 * skill due for review when one is due. It holds ten questions at most, every group whole, and is
 * kept as built once its stop starts. Null when the set's lessons have no question to ask.
 */
export async function buildSetPractice({
  facts,
  goal,
  now,
  skillIds,
}: PracticeInput & { skillIds: readonly string[] }): Promise<PracticeBlock | null> {
  const { items, listeningSkillIds, picks, structure } = await loadQuestions({
    facts,
    goal,
    now,
    questions: SET_PRACTICE_QUESTIONS,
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
    horizon: getReviewHorizon({ finalStretchStart: null, goal, localDate: today, timeZone }),
    listeningSkillIds,
    netScoring: isNetScored(structure),
    picks,
    planLessons: toPlanLessons(facts.items),
    reserved: asked,
    skillIds: facts.graph.skills
      .map((skill) => skill.skillId)
      .filter((id) => !skillIds.includes(id)),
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
 * A free learner's all-topic test: questions across every topic of the goal, in one sitting. It
 * stands where a mock would, so the ten-question cap doesn't hold it.
 */
export async function buildTopicTest({
  facts,
  goal,
  now,
}: PracticeInput): Promise<PracticeBlock | null> {
  const skillIds = facts.graph.skills.map((skill) => skill.skillId);

  const { items, structure } = await loadQuestions({
    everySkill: true,
    facts,
    goal,
    now,
    questions: TOPIC_TEST_QUESTIONS,
    skillIds,
  });

  if (items.length === 0) {
    return null;
  }

  const asked = [...new Set(items.map((item) => item.skillId))];

  return {
    estimatedMinutes: toMinutes(items.length * PRACTICE_MINUTES_PER_QUESTION),
    payload: toBlockPayload({
      fullReview: skillIds.every((skillId) => asked.includes(skillId)),
      itemIds: items.map((item) => item.itemId),
      netScored: isNetScored(structure),
      skillIds: asked,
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
