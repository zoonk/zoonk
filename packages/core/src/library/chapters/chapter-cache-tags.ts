import "server-only";
import { db } from "@zoonk/db";
import { getCourseCurriculumCacheTag, getLibraryChapterCacheTag, siteTag } from "../../cache/tags";

/** What says which reads show a chapter in one course. */
export const PLACEMENT = {
  columns: { courseId: true },
  with: { course: { columns: { organizationId: true } } },
} as const;

type Placement = { course: { organizationId: string | null }; courseId: string };

/**
 * Tag outlines by course: Next.js limits entries to 128 tags, fewer than a course may have chapters.
 * A company's page lists its lessons by their first picture, their length and their names.
 */
export function placementCacheTags(placements: readonly Placement[]): string[] {
  return placements.flatMap(({ course, courseId }) => [
    getCourseCurriculumCacheTag(courseId),
    ...(course.organizationId ? [siteTag(course.organizationId)] : []),
  ]);
}

export async function getChapterCacheTags(chapterId: string): Promise<string[]> {
  const placements = await db.query.courseChapters.findMany({ ...PLACEMENT, where: { chapterId } });
  return [getLibraryChapterCacheTag(chapterId), ...placementCacheTags(placements)];
}

export async function getLessonOutlineCacheTags(lessonId: string): Promise<string[]> {
  const placements = await db.query.courseChapters.findMany({
    ...PLACEMENT,
    where: { chapter: { lessons: { lessonId } } },
  });

  return placementCacheTags(placements);
}
