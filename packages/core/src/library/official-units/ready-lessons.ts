import "server-only";
import { type ContentStage, db, sameAs } from "@zoonk/db";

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
  const lessons = await db.query.lessons.findMany({
    columns: { id: true },
    where: {
      id: { in: [...lessonIds] },
      language,
      setAsideAt: { isNull: true },
      stage: sameAs(stage),
    },
  });

  return lessons.map(({ id }) => id);
}
