import "server-only";
import { db } from "@zoonk/db";
import {
  type PlacementQuickFormat,
  getPlacementQuickFormat,
} from "../learner/placement/placement-quick-format";
import { readLearnerExamContent } from "../library/exams/words/learner-exam";
import { readItemSetTitle } from "../library/items/item-set-content";
import { ITEM_WRITING_SKILL_SELECT } from "../library/items/item-writing-skill";
import { listPastQuestionExamples } from "../library/items/past-question-examples";
import { LIBRARY_BANK } from "../library/items/question-bank";
import { loadUsedSituations } from "../library/items/used-situations";
import { getSkillArea } from "../plans/path/graph-areas";
import { readItemExamPlan, toItemExam } from "./item-exam";
import { type PlacementItemSkill } from "./placement-item-skills";

const SET_AREAS = 2;

const SKILLS_PER_SET = 3;

export type ItemSetTarget = {
  format: PlacementQuickFormat;
  /** Two or three skills of one area, each with the goal's exam and how its questions look. */
  skills: PlacementItemSkill[];
  usedTitles: string[];
};

/** Workflow bridge: goalId must come from the authenticated public boundary; non-exam goals return no targets. */
export async function pickItemSetTargets({
  goalId,
  mockSkillIds,
}: {
  goalId: string;
  mockSkillIds?: readonly string[];
}): Promise<ItemSetTarget[]> {
  const plan = await readItemExamPlan(goalId);

  if (!plan) {
    return [];
  }

  const { blueprint, firstRound, graph, listening } = plan;

  const needed = mockSkillIds && new Set(mockSkillIds);

  const firstSkills = graph.skills.filter(
    (skill) =>
      (needed ? needed.has(skill.skillId) : skill.round === firstRound) &&
      !listening.has(skill.skillId),
  );

  const [rows, sets] = await Promise.all([
    db.query.skills.findMany({
      ...ITEM_WRITING_SKILL_SELECT,
      where: { id: { in: firstSkills.map((skill) => skill.skillId) } },
    }),
    db.query.itemSets.findMany({
      columns: { content: true, mockOnly: true },
      where: { examBlueprintId: blueprint.id },
      with: { items: { columns: { skillId: true } } },
    }),
  ]);

  const covered = new Set(
    sets.filter((set) => !set.mockOnly).flatMap((set) => set.items.map((item) => item.skillId)),
  );

  const usedTitles = sets.flatMap((set) => readItemSetTitle(set.content) ?? []);
  const exam = toItemExam(blueprint);
  const format = getPlacementQuickFormat(readLearnerExamContent(blueprint).structure);

  const areas = Map.groupBy(firstSkills, (skill) => {
    const row = rows.find((candidate) => candidate.id === skill.skillId);

    return JSON.stringify([getSkillArea(skill), row?.audience ?? null, row?.country ?? null]);
  });

  const targets = [...areas.values()]
    .filter(
      (skills) =>
        skills.length >= 2 && (needed || !skills.some((skill) => covered.has(skill.skillId))),
    )
    .map((skills) => skills.toSorted((a, b) => (b.weight ?? 0) - (a.weight ?? 0)))
    .toSorted((a, b) => (b[0]?.weight ?? 0) - (a[0]?.weight ?? 0))
    .slice(0, SET_AREAS)
    .map((skills) => ({
      format,
      skills: skills
        .slice(0, SKILLS_PER_SET)
        .flatMap((skill) => rows.find((row) => row.id === skill.skillId) ?? [])
        .map((row) => ({ ...row, exam, usedSituations: [] })),
      usedTitles,
    }))
    .filter((target) => target.skills.length >= 2);

  if (needed) {
    return targets;
  }

  const usedSituations = await loadUsedSituations({
    bank: LIBRARY_BANK,
    examBlueprintId: blueprint.id,
    includeMockReserve: true,
    skillIds: targets.flatMap((target) => target.skills.map((skill) => skill.id)),
  });

  return Promise.all(
    targets.map(async (target) => {
      const pastQuestions = await listPastQuestionExamples({
        examBlueprintId: blueprint.id,
        skillIds: target.skills.map((skill) => skill.id),
      });

      return {
        ...target,
        skills: target.skills.map((skill) => ({
          ...skill,
          exam: { ...exam, pastQuestions },
          usedSituations: usedSituations.get(skill.id) ?? [],
        })),
      };
    }),
  );
}
