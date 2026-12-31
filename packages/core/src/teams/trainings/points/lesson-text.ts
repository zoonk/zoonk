import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { CURRENT_STEPS } from "../../../library/lessons/lesson-versions";
import { listWaitingLessons } from "../../writing/waiting-lessons";
import { toPlainWords } from "./plain-words";
import { readShownWords } from "./shown-words";

export type LessonText = { id: string; text: string; title: string };

export async function readLessonTexts(
  db: TransactionClient,
  lessonIds: readonly string[],
): Promise<LessonText[]> {
  const lessons = await db.query.lessons.findMany({
    columns: { id: true, title: true },
    where: { id: { in: [...lessonIds] } },
    with: {
      steps: {
        columns: { content: true },
        orderBy: { position: "asc" },
        where: CURRENT_STEPS,
        with: { item: { columns: { content: true } } },
      },
    },
  });

  const byId = new Map(lessons.map((lesson) => [lesson.id, lesson]));
  const readShown = await readShownWords(db, lessons);

  return lessonIds.flatMap((id) => {
    const lesson = byId.get(id);

    return lesson
      ? [
          {
            id,
            text: lesson.steps
              .flatMap(({ content, item }) => [
                toPlainWords(content),
                ...readShown(content),
                toPlainWords(item?.content),
              ])
              .filter(Boolean)
              .join("\n"),
            title: lesson.title,
          },
        ]
      : [];
  });
}

/** A new version that waits for a yes is read in the place of its lesson, since it's what the yes is about. */
export async function readNewestLessonTexts(
  db: TransactionClient,
  { lessonIds, organizationId }: { lessonIds: readonly string[]; organizationId: string },
): Promise<LessonText[]> {
  const waiting = await listWaitingLessons(db, { lessonIds, organizationId });
  const written = waiting.filter(({ isWritten }) => isWritten);
  const versionOf = new Map(written.map(({ id, lessonId }) => [lessonId, id]));
  const lessonOf = new Map(written.map(({ id, lessonId }) => [id, lessonId]));

  const texts = await readLessonTexts(
    db,
    lessonIds.map((id) => versionOf.get(id) ?? id),
  );

  return texts.map((lesson) => ({ ...lesson, id: lessonOf.get(lesson.id) ?? lesson.id }));
}
