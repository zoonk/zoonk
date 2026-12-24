import "server-only";
import { type ServedSpeed } from "@zoonk/ai/provider-options";
import { and, prisma } from "@zoonk/db";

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

  const goal = await prisma.orm.public.Goal.where((row) =>
    and(
      row.id.eq(goalId),
      row.plan.some((plan) =>
        plan.items.none((item) => and(item.kind.eq("lesson"), item.status.eq("done"))),
      ),
    ),
  )
    .select("openingLessonId")
    .include("plan", (plan) =>
      plan.select("id").include("items", (items) =>
        items
          .where({ kind: "lesson", status: "todo" })
          .orderBy((entry) => entry.position.asc())
          .limit(1)
          .select("lessonId"),
      ),
    )
    .first();

  const firstLessonId = goal?.plan?.items[0]?.lessonId ?? goal?.openingLessonId;
  return firstLessonId === lessonId ? "fast" : undefined;
}
