import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { loadSkillSurvivors } from "./update-learner-skill";

export async function loadLessonPlanSkillIds({
  lessonIds,
  userId,
}: {
  lessonIds: readonly string[];
  userId: string;
}): Promise<Map<string, string[]>> {
  if (lessonIds.length === 0) {
    return new Map();
  }

  const items = await db
    .selectDistinct({ lessonId: tables.planItems.lessonId, skillId: tables.planItems.skillId })
    .from(tables.planItems)
    .where(
      matching.planItems({
        lessonId: { in: [...lessonIds] },
        plan: { goal: { kind: { ne: "explain" }, userId } },
        skillId: { isNotNull: true },
      }),
    );

  const survivorOf = await loadSkillSurvivors(items.flatMap((item) => item.skillId ?? []));

  return new Map(
    [...Map.groupBy(items, (item) => item.lessonId ?? "")].map(([lessonId, rows]) => [
      lessonId,
      [...new Set(rows.flatMap((row) => (row.skillId ? [survivorOf(row.skillId)] : [])))],
    ]),
  );
}

/** Uses plan skills when a lesson belongs to a plan, otherwise its own skills. */

/** Lesson answers map to the plan's skill when available; other answers keep their recorded skill. */
