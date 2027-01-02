import "server-only";
import { type ClassLesson } from "@zoonk/ai/tasks/schools/format-school-class";
import { db, foundRow } from "@zoonk/db";
import { loadChapterLessons } from "../lessons/_utils/chapter-lessons";
import { loadLessonDocuments } from "../lessons/_utils/lesson-sources";
import { formatMaterialPages } from "../sources/material-pages";
import { type PlanSource } from "./school-unit-contract";

/** What the class's writer knows of the unit's lessons that are ready, in teaching order. */
export async function loadClassLessons(lessonIds: readonly string[]): Promise<ClassLesson[]> {
  const lessons = await db.query.lessons.findMany({
    columns: { canDo: true, homeChapterId: true, id: true, title: true },
    where: { contentStatus: "completed", id: { in: [...lessonIds] }, setAsideAt: { isNull: true } },
  });

  const loaded = await Promise.all(
    [...new Set(lessons.map(({ homeChapterId }) => homeChapterId))].map((chapterId) =>
      loadChapterLessons({
        chapterId,
        // No lesson of the chapter is left out as the one being written.
        lessonId: chapterId ?? "",
        readers: { ownerId: null, teamId: null },
      }),
    ),
  );

  const written = new Map(loaded.flat().map((lesson) => [lesson.title, lesson]));

  return lessonIds.flatMap((id) => {
    const lesson = lessons.find((row) => row.id === id);

    return lesson
      ? [
          {
            canDo: lesson.canDo ?? "",
            cases: written.get(lesson.title)?.examples ?? [],
            ideas: written.get(lesson.title)?.ideas ?? [],
            title: lesson.title,
          },
        ]
      : [];
  });
}

/** The unit's official documents, as its lessons on the item read them, and what each is called. */
export async function loadClassSources({
  lessonId,
  query,
}: {
  lessonId: string;
  query: string;
}): Promise<{ sourceNames: PlanSource[]; sources?: string }> {
  const lesson = foundRow(
    await db.query.lessons.findFirst({
      columns: {},
      where: { id: lessonId },
      with: {
        homeChapter: { columns: { homeCourseId: true, id: true } },
        sources: {
          columns: {},
          with: { source: { columns: { publisher: true, title: true, url: true } } },
        },
      },
    }),
  );

  const { sources } = await loadLessonDocuments({
    chapterId: lesson.homeChapter?.id ?? null,
    courseId: lesson.homeChapter?.homeCourseId ?? null,
    lessonId,
    query,
  });

  return sources.length > 0
    ? {
        sourceNames: lesson.sources.map(({ source }) => source),
        sources: formatMaterialPages(sources),
      }
    : { sourceNames: [] };
}
