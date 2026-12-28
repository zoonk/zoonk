import "server-only";
import { type OptionSelect } from "@zoonk/ai/tasks/items/item-schemas";
import { type Filter, count, db, matching, tables } from "@zoonk/db";
import { getPlacementQuickFormat } from "../learner/placement/placement-quick-format";
import { getGoalField, getItemAudienceFilter } from "../library/items/item-field";
import { isLightQuestion } from "../library/items/item-reading";
import { type QuestionBank } from "../library/items/question-bank";
import { loadExamStructure } from "../sessions/_utils/exam-structure";
import { QUESTION_CAP } from "../sessions/question-cap";
import { type ChallengeQuestionsRequest } from "./challenge-questions";
import { type StopQuestions, admitWriting, listWrittenSkills, toKey } from "./stop-questions";

async function countBySkill(where: Filter<"items">): Promise<Map<string, number>> {
  const rows = await db
    .select({ skillId: tables.items.skillId, total: count() })
    .from(tables.items)
    .where(matching.items(where))
    .groupBy(tables.items.skillId);

  return new Map(rows.map((row) => [row.skillId, row.total]));
}

/**
 * What a Review can count on. For an exam that's only its own questions short enough to read at a
 * glance: a general one doesn't prepare for it, and ten long ones would take half an hour.
 */
async function countRested({
  examBlueprintId,
  where,
}: {
  examBlueprintId: string | null;
  where: Filter<"items">;
}): Promise<Map<string, number>> {
  if (!examBlueprintId) {
    return countBySkill(where);
  }

  const items = await db.query.items.findMany({
    columns: { content: true, skillId: true },
    where: { AND: [where, { examBlueprintId }] },
  });

  const quick = items.filter((item) => isLightQuestion(item.content));

  return new Map(
    [...Map.groupBy(quick, (item) => item.skillId)].map(([id, own]) => [id, own.length]),
  );
}

/** Three on each of four topics: the ten a Review asks, and two to spare for the ones a check drops. */
const REVIEWED_SKILLS = 4;
const REVIEW_QUESTIONS = 12;

/**
 * The questions a goal's next Review is short of, spread over the first topics somebody can write
 * for. One answered lately doesn't count, so the Review doesn't repeat itself.
 */
export async function planReviewQuestions({
  bank,
  coming,
  goal,
  picks,
  since,
  skillIds,
  targetId,
}: Pick<StopQuestions, "goal" | "skillIds" | "targetId"> & {
  bank: QuestionBank;
  /** How many questions already on their way each skill gets. */
  coming: ReadonlyMap<string, number>;
  /** The ways of answering the goal's Review asks. */
  picks: readonly OptionSelect[];
  /** A question answered from here on was asked lately. */
  since: Date;
}): Promise<ChallengeQuestionsRequest> {
  const written = (await listWrittenSkills({ goal, skillIds })).slice(0, REVIEWED_SKILLS);

  if (written.length === 0) {
    return { status: "ready" };
  }

  const quickFormat = getPlacementQuickFormat(await loadExamStructure(goal));

  const askable = {
    ...getItemAudienceFilter({
      bank,
      examBlueprintId: goal.examBlueprintId,
      field: getGoalField(goal.details),
      picks,
      userId: goal.userId,
    }),
    format: quickFormat,
    skillId: { in: written },
  } satisfies Filter<"items">;

  const [held, rested] = await Promise.all([
    // What the writer itself counts toward its target.
    countBySkill({
      ...getItemAudienceFilter({ bank, examBlueprintId: goal.examBlueprintId, picks: [1] }),
      format: quickFormat,
      skillId: { in: written },
    }),
    countRested({
      examBlueprintId: goal.examBlueprintId,
      where: { ...askable, NOT: { attempts: { answeredAt: { gte: since }, userId: goal.userId } } },
    }),
  ]);

  const ready = written.map((skillId) => ({
    questions: (rested.get(skillId) ?? 0) + (coming.get(skillId) ?? 0),
    skillId,
  }));

  const total = ready.reduce((sum, { questions }) => sum + questions, 0);

  if (total >= QUESTION_CAP && ready.every(({ questions }) => questions > 0)) {
    return { status: "ready" };
  }

  const needed = Math.ceil(REVIEW_QUESTIONS / written.length);

  const writes = ready.flatMap(({ questions, skillId }) => {
    const questionsPerSkill = needed - questions;
    const saved = (held.get(skillId) ?? 0) + (coming.get(skillId) ?? 0);

    return questionsPerSkill > 0
      ? [{ questionsPerSkill, skillIds: [skillId], target: saved + questionsPerSkill }]
      : [];
  });

  return writes.length === 0
    ? { status: "ready" }
    : admitWriting({
        goal,
        // Learners short of the same questions share one run, and no other request joins it.
        key: `review:${toKey([bank.owner.organizationId, goal.examBlueprintId, quickFormat, writes])}`,
        platform: null,
        targetId,
        writes,
      });
}
