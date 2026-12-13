import "server-only";
import { CourseLevel, prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheLife, cacheTag } from "next/cache";
import { getCourseCacheTag, getCourseCurriculumCacheTag } from "../../cache/tags";
import { toContentCountryView } from "../../goals/_utils/content-country-view";
import {
  canViewLibraryRow,
  filterPublicLibraryRows,
  filterVisibleLibraryRows,
} from "../_utils/library-visibility";
import { getDefaultLessonMinutes } from "../lessons/lesson-minutes";

const LEVEL_ORDER = Object.values(CourseLevel);

const outlineLessonSelect = {
  description: true,
  estimatedMinutes: true,
  homeChapterId: true,
  id: true,
  identityKey: true,
  level: true,
  ownerId: true,
  slug: true,
  targetLanguage: true,
  title: true,
  visibility: true,
} as const;

async function getCachedLibraryCourse(courseId: string) {
  "use cache";
  cacheLife("catalog");
  cacheTag(getCourseCacheTag(courseId), getCourseCurriculumCacheTag(courseId));

  return prisma.course.findUnique({
    include: {
      courseChapters: {
        include: {
          chapter: {
            include: {
              lessons: {
                include: { lesson: { select: outlineLessonSelect } },
                orderBy: { position: "asc" },
              },
            },
          },
        },
        orderBy: [{ level: "asc" }, { position: "asc" }],
      },
      productRelease: { select: { name: true } },
    },
    where: { id: courseId },
  });
}

type CachedCourse = NonNullable<Awaited<ReturnType<typeof getCachedLibraryCourse>>>;
type CachedPlacement = CachedCourse["courseChapters"][number];
type VisibleRows = typeof filterVisibleLibraryRows;

async function toOutlineChapter(placement: CachedPlacement, visibleRows: VisibleRows) {
  const { lessons, ...chapter } = placement.chapter;

  const visibleLessons = await visibleRows(
    lessons.map(({ lesson: { identityKey, targetLanguage, ...lesson }, position }) => ({
      ...lesson,
      estimatedMinutes: getDefaultLessonMinutes({
        estimatedMinutes: lesson.estimatedMinutes,
        identityKey,
        targetLanguage,
      }),
      position,
    })),
  );

  return { ...chapter, lessons: visibleLessons, position: placement.position };
}

async function toLevelBands(placements: CachedPlacement[], visibleRows: VisibleRows) {
  const chapters = await Promise.all(
    placements.map(async (placement) => ({
      band: placement.level,
      chapter: await toOutlineChapter(placement, visibleRows),
    })),
  );

  return LEVEL_ORDER.map((level) => ({
    chapters: chapters.filter((item) => item.band === level).map((item) => item.chapter),
    level,
  })).filter((band) => band.chapters.length > 0);
}

async function getVisiblePlacements(
  placements: CachedPlacement[],
  visibleRows: VisibleRows,
): Promise<CachedPlacement[]> {
  const visibleChapters = await visibleRows(placements.map((item) => item.chapter));
  const visibleIds = new Set(visibleChapters.map((chapter) => chapter.id));

  return placements.filter((placement) => visibleIds.has(placement.chapterId));
}

async function toLibraryOutline(course: CachedCourse, visibleRows: VisibleRows) {
  const { courseChapters, productRelease, ...details } = course;

  const levels = await toLevelBands(
    await getVisiblePlacements(courseChapters, visibleRows),
    visibleRows,
  );

  const chapters = levels.flatMap((band) => band.chapters);
  const lessons = chapters.flatMap((chapter) => chapter.lessons);

  return {
    ...details,
    contentCountry: toContentCountryView({
      code: course.country,
      editable: false,
      kind: "content",
      language: course.language,
      source: "default",
    }),
    levels,
    release: productRelease ? { isPinned: course.isPinned, name: productRelease.name } : undefined,
    stats: {
      chapterCount: chapters.length,
      estimatedMinutes: lessons.reduce((sum, lesson) => sum + lesson.estimatedMinutes, 0),
      lessonCount: lessons.length,
    },
  };
}

export async function getLibraryCourse({ courseId }: { courseId: string }) {
  if (!isUuid(courseId)) {
    return null;
  }

  const course = await getCachedLibraryCourse(courseId);

  if (!course || !(await canViewLibraryRow({ ...course, ownerId: course.userId }))) {
    return null;
  }

  return toLibraryOutline(
    course,
    course.isPublished && course.visibility === "public"
      ? filterPublicLibraryRows
      : filterVisibleLibraryRows,
  );
}

/**
 * The outline anyone sees, without asking who's reading: it reads no session, so a shared cache
 * entry, such as a course's share card, can hold it.
 */
export async function getPublicLibraryCourse({ courseId }: { courseId: string }) {
  if (!isUuid(courseId)) {
    return null;
  }

  const course = await getCachedLibraryCourse(courseId);

  if (course?.visibility !== "public") {
    return null;
  }

  return toLibraryOutline(course, filterPublicLibraryRows);
}
