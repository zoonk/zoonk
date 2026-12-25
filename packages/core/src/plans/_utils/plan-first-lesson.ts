import "server-only";
import { type TransactionClient, db } from "@zoonk/db";

export async function findPlanFirstLessonId({
  currentLessonId,
  userId,
  db: client = db,
  goalId,
}: {
  currentLessonId?: string;
  userId?: string;
  db?: TransactionClient;
  goalId: string;
}): Promise<string | null> {
  const first = await client.query.planItems.findFirst({
    columns: { lessonId: true },
    orderBy: { position: "asc" },
    where: {
      kind: "lesson",
      plan: {
        goalId,
        ...(userId && { goal: { kind: { ne: "explain" }, status: "active", userId } }),
      },
      status: "todo",
      ...(currentLessonId && {
        OR: [{ lessonId: { isNull: true } }, { lessonId: { ne: currentLessonId } }],
      }),
    },
  });

  return first?.lessonId ?? null;
}
