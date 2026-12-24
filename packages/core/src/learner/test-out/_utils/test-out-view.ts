import "server-only";
import { type Goal, type TestOut, type TransactionClient, asc, db } from "@zoonk/db";
import { z } from "zod";
import { levelTestOutLevelSchema } from "../../../language/level-test/level-test-contract";
import {
  getGoalContentLanguage,
  inLearnerScript,
} from "../../../language/reading-script/_utils/learner-script";
import { getTrueFalseLabels } from "../../../library/exams/true-false-labels";
import { ITEM_IMAGE_INCLUDE } from "../../../library/items/item-image";
import { ITEM_SET_INCLUDE, toItemSetView } from "../../../library/items/item-sets";
import { itemsReadableBy } from "../../../library/items/question-bank";
import { parsePlanChangePayload } from "../../../plans/_utils/plan-change-payload";
import { canUndoChange } from "../../../plans/_utils/plan-change-view";
import { readChangeWithUndo } from "../../../plans/_utils/read-plan-changes";
import { loadExamStructure } from "../../../sessions/_utils/exam-structure";
import { findWeekBeat } from "../../../sessions/_utils/week-beat";
import { type FinishedChapter } from "../../../sessions/completion-contract";
import { type ProgressCelebration } from "../../../sessions/progress-celebration";
import {
  parsePlacementItem,
  toPlacementQuestionView,
} from "../../placement/_utils/placement-items";
import { countSkippableItems } from "./chapter-items";
import { loadTestOutPlan } from "./test-out-plan";
import { findTestOutEvent, readTestOutReceipt } from "./test-out-receipt";

const questionRefsSchema = z.array(
  z.object({ id: z.string(), skillId: z.string(), sortsOptions: z.literal(true).optional() }),
);

type ViewGoal = Pick<
  Goal,
  "createdAt" | "examBlueprintId" | "id" | "kind" | "language" | "targetLanguage" | "timezone"
>;

export type TestOutCelebration = ProgressCelebration & { finishedChapter: FinishedChapter | null };

export function readQuestionRefs(sitting: Pick<TestOut, "questions">) {
  return questionRefsSchema.safeParse(sitting.questions).data ?? [];
}

/** The sitting's answers in the order given, one per question. */
export async function loadSittingAnswers({
  testOutId,
  tx = db,
  userId,
}: {
  testOutId: string;
  tx?: TransactionClient;
  userId: string;
}) {
  const answers = await tx.query.attempts.findMany({
    columns: {
      answer: true,
      durationMs: true,
      isCorrect: true,
      itemId: true,
      localDate: true,
      skillId: true,
    },
    orderBy: (row) => [asc(row.answeredAt), asc(row.id)],
    where: { focusTestId: testOutId, userId },
    with: {
      item: {
        columns: { content: true, format: true },
        with: { set: { columns: { kind: true } } },
      },
    },
  });

  return answers.filter(
    (answer, index) => answers.findIndex((other) => other.itemId === answer.itemId) === index,
  );
}

async function loadQuestions(refs: ReturnType<typeof readQuestionRefs>, userId: string) {
  const rows = await db.query.items.findMany({
    where: { ...itemsReadableBy(userId), id: { in: refs.map(({ id }) => id) } },
    with: { ...ITEM_IMAGE_INCLUDE.with, ...ITEM_SET_INCLUDE.with },
  });

  return refs.flatMap(({ id, sortsOptions }) => {
    const row = rows.find((candidate) => candidate.id === id);
    const item = row ? parsePlacementItem(row) : null;

    return row && item
      ? [
          {
            ...toPlacementQuestionView({ item, sortsOptions: sortsOptions === true }),
            set: toItemSetView({ item: row, reveal: false }),
          },
        ]
      : [];
  });
}

/** `total` counts the test's questions, so a test stopped early reads as `answered` of them. */
async function readResult({
  goalId,
  testOutId,
  total,
  userId,
}: {
  goalId: string;
  testOutId: string;
  total: number;
  userId: string;
}) {
  const event = await findTestOutEvent({ goalId, testOutId, userId });

  if (!event) {
    return {
      answered: 0,
      changeId: null,
      correct: 0,
      lessonsSkipped: 0,
      passed: false,
      total,
      undone: false,
      week: null,
    };
  }

  const receipt = await readTestOutReceipt(event);

  const [change, week] = await Promise.all([
    receipt.changeId ? readChangeWithUndo({ changeId: receipt.changeId, goalId }) : null,
    findWeekBeat({ activityId: receipt.eventId, userId }),
  ]);

  const canUndo = Boolean(
    change?.snapshot &&
    (parsePlanChangePayload(change.payload).pathEffect ||
      change.plan.version === receipt.planVersion) &&
    canUndoChange({ change, planVersion: change.plan.version }),
  );

  return {
    answered: receipt.answered,
    changeId: canUndo ? receipt.changeId : null,
    correct: receipt.correct,
    lessonsSkipped: receipt.lessonsSkipped,
    passed: receipt.passed,
    total,
    undone: change?.status === "undone",
    week,
  };
}

/** What a pass could still skip: the lessons ahead that teach only the topics it asks about. */
async function countLessonsAhead(goal: ViewGoal, refs: readonly { skillId: string }[]) {
  const plan = await loadTestOutPlan(goal.id, { goal });
  const skills = [...new Set(refs.map(({ skillId }) => skillId))].map((id) => ({ id }));
  return countSkippableItems({ plan, skills });
}

/** Read-only. `celebration` is what the finishing request earned; every other read has none. */
export async function readTestOutView({
  celebration = null,
  goal,
  sitting,
  userId,
}: {
  celebration?: TestOutCelebration | null;
  goal: ViewGoal;
  sitting: TestOut;
  userId: string;
}) {
  const refs = readQuestionRefs(sitting);
  const finished = sitting.finishedAt !== null;

  const [questions, answers, chapter, structure, lessons, result] = await Promise.all([
    finished ? [] : loadQuestions(refs, userId),
    loadSittingAnswers({ testOutId: sitting.id, userId }),
    sitting.chapterId
      ? db.query.chapters.findFirst({ columns: { title: true }, where: { id: sitting.chapterId } })
      : null,
    loadExamStructure(goal),
    finished || refs.length === 0 ? 0 : countLessonsAhead(goal, refs),
    finished
      ? readResult({ goalId: goal.id, testOutId: sitting.id, total: refs.length, userId })
      : null,
  ]);

  const view = {
    answered: answers.length,
    celebration,
    chapterId: sitting.chapterId,
    chapterTitle: chapter?.title ?? null,
    id: sitting.id,
    lessonsAhead: lessons,
    level: levelTestOutLevelSchema.safeParse(sitting.level).data ?? null,
    questions,
    result,
    targetLanguage: sitting.level ? goal.targetLanguage : null,
    total: refs.length,
    trueFalseLabels: getTrueFalseLabels(structure),
  };

  return inLearnerScript(view, { language: getGoalContentLanguage(goal), userId });
}

export type TestOutView = Awaited<ReturnType<typeof readTestOutView>>;
