import "server-only";
import { type ServedSpeed } from "@zoonk/ai/provider-options";
import { db } from "@zoonk/db";

export async function getLessonWriterSpeed({
  goalId,
  lessonId,
}: {
  goalId?: string;
  lessonId: string;
}): Promise<ServedSpeed | undefined> {
  if (!goalId) {
    return undefined;
  }

  const goal = await db.query.goals.findFirst({
    columns: { openingLessonId: true },
    where: { id: goalId, plan: { NOT: { items: { kind: "lesson", status: "done" } } } },
    with: {
      plan: {
        columns: {},
        with: {
          items: {
            columns: { lessonId: true },
            limit: 1,
            orderBy: { position: "asc" },
            where: { kind: "lesson", status: "todo" },
          },
        },
      },
    },
  });

  const firstLessonId = goal?.plan?.items[0]?.lessonId ?? goal?.openingLessonId;
  return firstLessonId === lessonId ? "fast" : undefined;
}
