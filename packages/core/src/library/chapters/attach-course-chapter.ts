import "server-only";
import { type CourseChapter, type CourseLevel, type TransactionClient, prisma } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getCourseCurriculumCacheTag } from "../../cache/tags";
import {
  CHAPTER_ORGANIZATION_SELECT,
  COURSE_ORGANIZATION_SELECT,
  getContentOrganizationId,
  getCourseOrganizationId,
} from "../_utils/content-organization";
import { assertPlacementVisibility } from "../_utils/placement-visibility";
import { lockPlanSourceWrite, writePlanInputs } from "../_utils/plan-input-write";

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
    prisma.chapter.findUniqueOrThrow({
      select: { ...CHAPTER_ORGANIZATION_SELECT, ownerId: true, visibility: true },
      where: { id: chapterId },
    }),
    prisma.course.findUniqueOrThrow({
      select: { ...COURSE_ORGANIZATION_SELECT, userId: true, visibility: true },
      where: { id: courseId },
    }),
  ]);

  assertPlacementVisibility({
    child: { ...chapter, organizationId: getContentOrganizationId(chapter) },
    container: {
      organizationId: getCourseOrganizationId(course),
      ownerId: course.userId,
      visibility: course.visibility,
    },
  });

  const placement = await writePlanInputs(async (tx) => {
    await lockPlanSourceWrite(tx, { chapterIds: [chapterId], courseIds: [courseId], skillIds });

    const placed = await tx.courseChapter.findUnique({
      select: { level: true, position: true },
      where: { courseId_chapterId: { chapterId, courseId } },
    });

    const kept = placed?.level === level;

    const attached = await attachChapterToCourseInTransaction(tx, {
      area,
      chapterId,
      courseId,
      level,
      position: kept ? placed.position : position,
    });

    await tx.chapterSkill.createMany({
      data: skillIds.map((skillId) => ({ chapterId, skillId })),
      skipDuplicates: true,
    });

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
  return tx.courseChapter.upsert({
    create: { area, chapterId, courseId, level, position },
    update: { area, level, position },
    where: { courseId_chapterId: { chapterId, courseId } },
  });
}
