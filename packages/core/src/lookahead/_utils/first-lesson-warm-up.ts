import "server-only";
import { prisma } from "@zoonk/db";
import { NO_FINISHED_LESSON } from "../../library/warm-ups/_utils/no-finished-lesson-sql";
import { readReadyWarmUpId } from "../../library/warm-ups/claim-warm-up";

export async function findFirstLessonWarmUp({
  lessonId,
  userId,
}: {
  lessonId: string;
  userId: string;
}): Promise<string | null> {
  const [goal] = await prisma.$queryRaw<{ warmUpId: string }[]>`
    SELECT g.warm_up_id AS "warmUpId"
    FROM goals g
    WHERE g.user_id = ${userId}::uuid
      AND g.status <> 'archived'
      AND g.warm_up_id IS NOT NULL
      AND EXISTS (
        SELECT 1 FROM plan_items item JOIN plans plan ON plan.id = item.plan_id
        WHERE plan.goal_id = g.id AND item.lesson_id = ${lessonId}::uuid
      )
      AND ${NO_FINISHED_LESSON}
    LIMIT 1`;

  return readReadyWarmUpId(goal?.warmUpId ?? null);
}
