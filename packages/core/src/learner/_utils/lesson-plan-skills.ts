import "server-only";
import { and, prisma } from "@zoonk/db";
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

  const items = await prisma.orm.public.PlanItem.where((item) =>
    and(
      item.lessonId.in([...lessonIds]),
      item.plan.some((plan) =>
        plan.goal.some((goal) => and(goal.kind.neq("explain"), goal.userId.eq(userId))),
      ),
      item.skillId.isNotNull(),
    ),
  )
    .select("lessonId", "skillId")
    .distinct("lessonId", "skillId")
    .all();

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
