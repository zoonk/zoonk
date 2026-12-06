import "server-only";
import { inSessionReadingScript } from "../language/reading-script/_utils/learner-script";
import { getCatalogChapterPlacement } from "./_utils/catalog-chapter";

export async function listCatalogChapterLessons(input: { chapterId: string; courseId?: string }) {
  const found = await getCatalogChapterPlacement(input);

  if (!found) {
    return null;
  }

  return inSessionReadingScript(
    {
      chapterId: found.chapter.id,
      courseId: found.course.id,
      lessons: found.chapter.lessons.map((lesson, position) => ({ ...lesson, position })),
    },
    found.chapter.targetLanguage ?? found.course.targetLanguage,
  );
}
