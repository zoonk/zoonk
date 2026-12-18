import "server-only";
import { prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { loadGoalLens } from "../../profile/lens/load-goal-lens";

export async function buddyLesson({ goalId, userId }: { goalId: string; userId: string }) {
  const lens = await loadGoalLens({ goalId, userId });

  const ids = [...lens.forms, ...lens.world].flatMap(({ basis }) =>
    basis.kind === "saying" ? [basis.sayingId] : [],
  );

  if (ids.length === 0) {
    return [];
  }

  const saying = await prisma.learnerSaying.findFirst({
    orderBy: { updatedAt: "desc" },
    select: { sourceRef: true },
    where: { goalId, id: { in: ids }, removedAt: null, source: "buddy", userId },
  });

  const id = uuidSchema().safeParse(saying?.sourceRef).data;

  if (!id) {
    return [];
  }

  const question = await prisma.lessonQuestion.findFirst({
    select: { thread: { select: { libraryLessonId: true } } },
    where: { id, thread: { userId } },
  });

  const lessonId = question?.thread.libraryLessonId;
  return lessonId ? [lessonId] : [];
}
