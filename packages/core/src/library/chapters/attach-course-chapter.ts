import "server-only";
import {
  type CourseChapter,
  type CourseLevel,
  type TransactionClient,
  db,
  foundRow,
  tables,
} from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getCourseCurriculumCacheTag } from "../../cache/tags";
import {
  COURSE_ORGANIZATION_SELECT,
  getCourseOrganizationId,
} from "../_utils/content-organization";
import { assertPlacementVisibility } from "../_utils/placement-visibility";

/**
 * Placing a chapter already in the band keeps its place, since learners' plans follow the band's
 * order; one in another band moves. Retries do not add a second placement. `skillIds` are goal
 * skills the chapter teaches, tagged in the same write.
 */
export async function attachChapterToCourse({
  area,
  chapterId,
  courseId,
  level,
  position,
  skillIds = [],
}: {
  area?: string | null;
  chapterId: string;
  courseId: string;
  level: CourseLevel;
  position: number;
  skillIds?: readonly string[];
}): Promise<CourseChapter & { kept: boolean }> {
  const [chapter, course] = await Promise.all([
    db.query.chapters
      .findFirst({
        columns: { organizationId: true, ownerId: true, visibility: true },
        where: { id: chapterId },
      })
      .then(foundRow),
    db.query.courses
      .findFirst({
        columns: { ...COURSE_ORGANIZATION_SELECT.columns, userId: true, visibility: true },
        where: { id: courseId },
        with: { ...COURSE_ORGANIZATION_SELECT.with },
      })
      .then(foundRow),
  ]);

  assertPlacementVisibility({
    child: chapter,
    container: {
      organizationId: getCourseOrganizationId(course),
      ownerId: course.userId,
      visibility: course.visibility,
    },
  });

  const placement = await db.transaction(async (tx) => {
    const placed = await tx.query.courseChapters.findFirst({
      columns: { level: true, position: true },
      where: { chapterId, courseId },
    });

    const kept = placed?.level === level;

    const attached = await attachChapterToCourseInTransaction(tx, {
      area,
      chapterId,
      courseId,
      level,
      position: kept ? placed.position : position,
    });

    if (skillIds.length > 0) {
      await tx
        .insert(tables.chapterSkills)
        .values(skillIds.map((skillId) => ({ chapterId, skillId })))
        .onConflictDoNothing();
    }

    return { ...attached, kept };
  });

  revalidateCourseContent([getCourseCurriculumCacheTag(courseId)]);

  return placement;
}

export function attachChapterToCourseInTransaction(
  tx: TransactionClient,
  {
    area,
    chapterId,
    courseId,
    level,
    position,
  }: {
    area?: string | null;
    chapterId: string;
    courseId: string;
    level: CourseLevel;
    position: number;
  },
): Promise<CourseChapter> {
  return tx
    .insert(tables.courseChapters)
    .values({ area, chapterId, courseId, level, position })
    .onConflictDoUpdate({
      set: { area, level, position },
      target: [tables.courseChapters.courseId, tables.courseChapters.chapterId],
    })
    .returning()
    .then(foundRow);
}
