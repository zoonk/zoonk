import "server-only";
import { type ContentStage, prisma } from "@zoonk/db";

/** Which of these lessons a class of this age can have, in its language. */
export async function listReadyLessons({
  language,
  lessonIds,
  stage,
}: {
  language: string;
  lessonIds: readonly string[];
  stage: ContentStage | null;
}): Promise<string[]> {
  const lessons = await prisma.lesson.findMany({
    select: { id: true },
    where: { id: { in: [...lessonIds] }, language, setAsideAt: null, stage },
  });

  return lessons.map(({ id }) => id);
}
