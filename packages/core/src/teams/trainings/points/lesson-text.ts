import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { collectJsonStrings } from "@zoonk/utils/json";
import { CURRENT_STEPS } from "../../../library/lessons/lesson-versions";

export type LessonText = { id: string; text: string; title: string };

/** Everything a lesson says now, in the order of its screens. */
export async function readLessonTexts(
  db: TransactionClient,
  lessonIds: readonly string[],
): Promise<LessonText[]> {
  const lessons = await db.lesson.findMany({
    select: {
      id: true,
      steps: {
        orderBy: { position: "asc" },
        select: { content: true, item: { select: { content: true } } },
        where: CURRENT_STEPS,
      },
      title: true,
    },
    where: { id: { in: [...lessonIds] } },
  });

  const byId = new Map(lessons.map((lesson) => [lesson.id, lesson]));

  return lessonIds.flatMap((id) => {
    const lesson = byId.get(id);

    return lesson
      ? [
          {
            id,
            text: collectJsonStrings(
              lesson.steps.flatMap(({ content, item }) => [content, item?.content ?? null]),
            ).join("\n"),
            title: lesson.title,
          },
        ]
      : [];
  });
}
