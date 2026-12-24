import "server-only";
import { type CourseChapter, type CourseLevel, type TransactionClient, prisma } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getCourseCurriculumCacheTag } from "../../cache/tags";
import { getCourseOrganizationId } from "../_utils/content-organization";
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
    prisma.orm.public.Chapter.where({ id: chapterId })
      .select("organizationId", "ownerId", "visibility")
      .firstOrThrow(),
    prisma.orm.public.Course.where({ id: courseId })
      .select("organizationId", "userId", "visibility")
      .include("organization", (organization) => organization.select("slug"))
      .firstOrThrow(),
  ]);

  assertPlacementVisibility({
    child: chapter,
    container: {
      organizationId: getCourseOrganizationId(course),
      ownerId: course.userId,
      visibility: course.visibility,
    },
  });

  const placement = await prisma.transaction(async (tx) => {
    const placed = await tx.orm.public.CourseChapter.where({ chapterId, courseId })
      .select("level", "position")
      .first();

    const kept = placed?.level === level;

    const attached = await attachChapterToCourseInTransaction(tx, {
      area,
      chapterId,
      courseId,
      level,
      position: kept ? placed.position : position,
    });

    await tx.orm.public.ChapterSkill.createAndCount(
      skillIds.map((skillId) => ({ chapterId, skillId })),
      { onConflict: "skip" },
    );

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
  return tx.orm.public.CourseChapter.upsert({
    conflictOn: ["courseId", "chapterId"],
    create: { area, chapterId, courseId, level, position },
    update: { area, level, position },
  });
}
