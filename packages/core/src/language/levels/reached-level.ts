import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type PlanGraph, type PlanSettings } from "../../plans/path/plan-state";
import { getPlanLevelLabel, groupLevelItems, pickHigherLevel } from "./plan-levels";

/**
 * The level a plan shows now, to keep when the course's chapters change under it: a longer course
 * never takes back what the learner had reached. Undefined for a plan with no lessons.
 */
export async function readReachedLevel(
  tx: TransactionClient,
  {
    graph,
    planId,
    settings,
  }: { graph: PlanGraph; planId: string; settings: Pick<PlanSettings, "levelReached"> },
): Promise<string | undefined> {
  const items = await tx.query.planItems.findMany({
    columns: {
      chapterId: true,
      completedAt: true,
      kind: true,
      lessonId: true,
      lessons: true,
      minutes: true,
      skillId: true,
      status: true,
    },
    orderBy: { position: "asc" },
    where: { kind: "lesson", planId },
    with: {
      chapter: { columns: {}, with: { goalSkills: { columns: { skillId: true } } } },
      lesson: { columns: {}, with: { skills: { columns: { skillId: true } } } },
    },
  });

  const planned = new Set(graph.skills.map((skill) => skill.skillId));

  const lessons = items.flatMap(({ chapter, chapterId, lesson, lessonId }) => {
    const taught = [...(lesson?.skills ?? []), ...(chapter?.goalSkills ?? [])];
    const skillIds = [...new Set(taught.map(({ skillId }) => skillId))];
    const own = skillIds.filter((id) => planned.has(id));

    return lessonId && own.length > 0 ? [{ chapterId, lessonId, skillIds: own }] : [];
  });

  const skills = await tx.query.skills.findMany({
    columns: { cefrLevel: true, id: true, level: true },
    where: { id: { in: [...planned] } },
  });

  const shown = getPlanLevelLabel(
    groupLevelItems({
      items,
      scope: { lessons },
      skills: new Map(skills.map((skill) => [skill.id, skill])),
    }),
  );

  return pickHigherLevel(shown, settings.levelReached) ?? undefined;
}
