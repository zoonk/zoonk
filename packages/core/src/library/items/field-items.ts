import "server-only";
import { type Skill, count, db, foundRow, matching, tables } from "@zoonk/db";
import { parsePlanGraph } from "../../plans/path/plan-state";
import { type ContentOwner } from "../_utils/content-organization";
import { ITEM_WRITING_SKILL_SELECT, type ItemWritingSkill } from "./item-writing-skill";
import { loadQuestionBank } from "./load-question-bank";
import { type QuestionBank, getBankFilter, getQuestionOwner } from "./question-bank";
import { loadUsedSituations } from "./used-situations";

export const FIELD_ITEMS_PER_SKILL = 4;

const MAX_FIELD_SKILLS = 8;

type FieldItemSkill = Omit<ItemWritingSkill, "targetLanguage"> & Pick<Skill, "example">;

export type FieldItemTarget = {
  contentOwner: ContentOwner;
  field: string;
  skill: FieldItemSkill;
  usedSituations: string[];
};

async function findSkillsWithoutFieldItems({
  bank,
  field,
  skillIds,
}: {
  bank: QuestionBank;
  field: string;
  skillIds: readonly string[];
}): Promise<FieldItemTarget[]> {
  const uniqueSkillIds = [...new Set(skillIds)];

  const [skills, fieldItemCounts] = await Promise.all([
    db.query.skills.findMany({
      columns: { ...ITEM_WRITING_SKILL_SELECT.columns, example: true },
      where: { id: { in: [...uniqueSkillIds] }, mergedIntoId: { isNull: true } },
    }),
    db
      .select({ skillId: tables.items.skillId, total: count() })
      .from(tables.items)
      .where(
        matching.items({ ...getBankFilter(bank), field, skillId: { in: [...uniqueSkillIds] } }),
      )
      .groupBy(tables.items.skillId),
  ]);

  const countBySkill = new Map(fieldItemCounts.map((row) => [row.skillId, row.total]));

  const targets = uniqueSkillIds
    .flatMap((skillId) => skills.find((skill) => skill.id === skillId) ?? [])
    .filter(
      (skill) => !skill.targetLanguage && (countBySkill.get(skill.id) ?? 0) < FIELD_ITEMS_PER_SKILL,
    )
    .slice(0, MAX_FIELD_SKILLS);

  const usedSituations = await loadUsedSituations({
    bank,
    field,
    includeMockReserve: true,
    skillIds: targets.map((skill) => skill.id),
  });

  return targets.map(({ targetLanguage: _targetLanguage, ...skill }) => ({
    contentOwner: getQuestionOwner(bank, skill.id),
    field,
    skill,
    usedSituations: usedSituations.get(skill.id) ?? [],
  }));
}

/** Internal workflow bridge: the public boundary must already have authorized the goal. */
export async function listGoalFieldItemTargets({
  field,
  goalId,
}: {
  field: string;
  goalId: string;
}): Promise<FieldItemTarget[]> {
  const goal = foundRow(
    await db.query.goals.findFirst({
      columns: { id: true, primaryCourseId: true, userId: true },
      where: { id: goalId },
      with: { plan: { columns: { graph: true } } },
    }),
  );

  const graph = parsePlanGraph(goal.plan?.graph);
  const { skills } = graph;
  const firstRound = Math.min(...skills.map((skill) => skill.round));

  return findSkillsWithoutFieldItems({
    bank: await loadQuestionBank({ goal, graph }),
    field,
    skillIds: skills.filter((skill) => skill.round === firstRound).map((skill) => skill.skillId),
  });
}

export async function listLessonFieldItemTargets({
  field,
  goalId,
  lessonIds,
}: {
  field: string;
  goalId: string;
  lessonIds: readonly string[];
}): Promise<FieldItemTarget[]> {
  const goal = foundRow(
    await db.query.goals.findFirst({
      columns: { id: true, primaryCourseId: true, userId: true },
      where: { id: goalId },
    }),
  );

  const lessonSkills = await db.query.lessonSkills.findMany({
    columns: { lessonId: true, skillId: true },
    orderBy: { createdAt: "asc" },
    where: { lessonId: { in: [...lessonIds] } },
  });

  const skillIds = lessonIds.flatMap((lessonId) =>
    lessonSkills.filter((row) => row.lessonId === lessonId).map((row) => row.skillId),
  );

  return findSkillsWithoutFieldItems({ bank: await loadQuestionBank({ goal }), field, skillIds });
}
