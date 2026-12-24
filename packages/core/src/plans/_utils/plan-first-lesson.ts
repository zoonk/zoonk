import "server-only";
import { type TransactionClient, and, or, prisma } from "@zoonk/db";

export async function findPlanFirstLessonId({
  currentLessonId,
  userId,
  db = prisma,
  goalId,
}: {
  currentLessonId?: string;
  userId?: string;
  db?: TransactionClient;
  goalId: string;
}): Promise<string | null> {
  const first = await db.orm.public.PlanItem.where({ kind: "lesson", status: "todo" })
    .where((item) => item.plan.some({ goalId }))
    .with(
      (query) =>
        userId &&
        query.where((item) =>
          item.plan.some((plan) =>
            plan.goal.some((goal) =>
              and(goal.kind.neq("explain"), goal.status.eq("active"), goal.userId.eq(userId)),
            ),
          ),
        ),
    )
    .with(
      (query) =>
        currentLessonId &&
        query.where((item) => or(item.lessonId.isNull(), item.lessonId.neq(currentLessonId))),
    )
    .orderBy((item) => item.position.asc())
    .select("lessonId")
    .first();

  return first?.lessonId ?? null;
}
