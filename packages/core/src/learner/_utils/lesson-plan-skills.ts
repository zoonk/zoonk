import "server-only";
import { prisma } from "@zoonk/db";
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

  const items = await prisma.planItem.findMany({
    distinct: ["lessonId", "skillId"],
    select: { lessonId: true, skillId: true },
    where: {
      lessonId: { in: [...lessonIds] },
      plan: { goal: { kind: { not: "explain" }, userId } },
      skillId: { not: null },
    },
  });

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
