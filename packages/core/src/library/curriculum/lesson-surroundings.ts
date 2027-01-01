import "server-only";
import { loadCourseReadersKnow } from "../../brands/written-courses/readers-know";
import { loadLessonLens } from "../../profile/sayings/_utils/lesson-lens";
import { loadLessonDataTables } from "../data-tables/load-data-tables";
import { loadLessonExams, loadLessonShortAnswers } from "../lessons/_utils/lesson-exams";
import { loadLessonDocuments } from "../lessons/_utils/lesson-sources";
import { formatMaterialPages } from "../sources/material-pages";

type LessonPlace = { chapterId: string | null; courseId: string | null; lessonId: string };

/**
 * What a lesson is planned from beyond its own title: its learners' exams and words, and the pages,
 * tables and laws it's built on. A second take reads the pages of the lesson it teaches again
 * (`documentsOf`), since nothing links them to it.
 */
export async function loadLessonSurroundings({
  documentsOf,
  goalsOf,
  lesson: { language, ownerId },
  query,
}: {
  documentsOf?: LessonPlace;
  goalsOf: LessonPlace;
  lesson: { language: string; ownerId: string | null };
  query: string;
}) {
  const [{ material, sources }, exams, shortAnswers, lens, data, readersKnow] = await Promise.all([
    loadLessonDocuments({ ...(documentsOf ?? goalsOf), query }),
    loadLessonExams({ ...goalsOf, language }),
    loadLessonShortAnswers({ ...goalsOf, language }),
    loadLessonLens({ goalsOf, ownerId }),
    loadLessonDataTables(goalsOf.lessonId),
    loadCourseReadersKnow((documentsOf ?? goalsOf).courseId),
  ]);

  return {
    data: data.length > 0 ? data : undefined,
    exams: material.length > 0 ? [] : exams,
    lens,
    material: material.length > 0 ? formatMaterialPages(material) : undefined,
    readersKnow,
    shortAnswers,
    sources: sources.length > 0 ? formatMaterialPages(sources) : undefined,
  };
}

/** A second take or a follow-up sits in no chapter: its own plan item is what ties it to a goal. */
export function outsideChapters(lessonId: string): LessonPlace {
  return { chapterId: null, courseId: null, lessonId };
}
