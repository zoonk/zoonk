import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";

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
  const first = await db.planItem.findFirst({
    orderBy: { position: "asc" },
    select: { lessonId: true },
    where: {
      kind: "lesson",
      plan: {
        goalId,
        ...(userId && { goal: { kind: { not: "explain" }, status: "active", userId } }),
      },
      status: "todo",
      ...(currentLessonId && { OR: [{ lessonId: null }, { lessonId: { not: currentLessonId } }] }),
    },
  });

  return first?.lessonId ?? null;
}
