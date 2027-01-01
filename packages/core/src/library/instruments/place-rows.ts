import "server-only";
import { type TransactionClient, eq, matching, tables } from "@zoonk/db";
import { type SavedLesson } from "./save-instrument-course";
import { INSTRUMENT_LEVEL } from "./save-rows";

/** Puts the course's chapters, their lessons and what each teaches in the method's order. */
export async function placeRows(
  tx: TransactionClient,
  {
    chapters,
    courseId,
    lessons,
    skillIds,
  }: {
    chapters: readonly { id: string }[];
    courseId: string;
    lessons: readonly SavedLesson[];
    skillIds: ReadonlyMap<string, string>;
  },
) {
  const tags = lessons.flatMap((lesson) => {
    const skillId = skillIds.get(lesson.key);
    return skillId ? [{ chapterId: lesson.homeChapterId, lessonId: lesson.id, skillId }] : [];
  });

  await tx.delete(tables.courseChapters).where(eq(tables.courseChapters.courseId, courseId));

  if (chapters.length > 0) {
    await tx
      .insert(tables.courseChapters)
      .values(
        chapters.map(({ id }, position) => ({
          chapterId: id,
          courseId,
          level: INSTRUMENT_LEVEL,
          position,
        })),
      );
  }

  const chapterIds = chapters.map((chapter) => chapter.id);

  await tx
    .delete(tables.chapterLessons)
    .where(matching.chapterLessons({ chapterId: { in: [...chapterIds] } }));

  const rows = chapterIds.flatMap((chapterId) =>
    lessons
      .filter((lesson) => lesson.homeChapterId === chapterId)
      .map((lesson, position) => ({ chapterId, lessonId: lesson.id, position })),
  );

  if (rows.length > 0) {
    await tx.insert(tables.chapterLessons).values(rows);
  }

  if (tags.length > 0) {
    await tx
      .insert(tables.lessonSkills)
      .values(tags.map(({ lessonId, skillId }) => ({ lessonId, skillId })))
      .onConflictDoNothing();
  }

  await tx
    .delete(tables.chapterSkills)
    .where(matching.chapterSkills({ chapterId: { in: [...chapterIds] } }));

  if (tags.length > 0) {
    await tx
      .insert(tables.chapterSkills)
      .values(tags.map(({ chapterId, skillId }) => ({ chapterId, skillId })));
  }
}
