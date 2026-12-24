import "server-only";
import { type LibraryVisibility, prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheLife, cacheTag } from "next/cache";
import {
  getCourseCacheTag,
  getLibraryChapterCacheTag,
  getLibraryLessonCacheTag,
} from "../../cache/tags";

/** A chapter with what its own page's address needs. */
const withHomeCourse = prisma.orm.public.Chapter.fragment((chapters) =>
  chapters
    .select("id", "slug", "visibility")
    .include("homeCourse", (course) =>
      course
        .select("id", "isPublished", "language", "slug", "visibility")
        .include("organization", (organization) => organization.select("kind", "slug")),
    ),
);

type HomeCourse = {
  isPublished: boolean;
  language: string;
  organization: { kind: string; slug: string } | null;
  slug: string;
  visibility: LibraryVisibility;
};

type CourseRoute = { brandSlug: string; courseSlug: string; language: string };
export type ChapterRoute = CourseRoute & { chapterSlug: string };
export type LessonRoute = ChapterRoute & { lessonSlug: string };

function toCourseRoute(course: HomeCourse | null): CourseRoute | null {
  if (!course?.isPublished || course.visibility !== "public") {
    return null;
  }

  if (course.organization?.kind !== "brand") {
    return null;
  }

  return {
    brandSlug: course.organization.slug,
    courseSlug: course.slug,
    language: course.language,
  };
}

function toChapterRoute(
  chapter: { homeCourse: HomeCourse | null; slug: string; visibility: LibraryVisibility } | null,
): ChapterRoute | null {
  if (chapter?.visibility !== "public") {
    return null;
  }

  const courseRoute = toCourseRoute(chapter.homeCourse);
  return courseRoute ? { ...courseRoute, chapterSlug: chapter.slug } : null;
}

async function getCachedChapterHomeRoute(chapterId: string) {
  "use cache";
  cacheLife("catalog");
  cacheTag(getLibraryChapterCacheTag(chapterId));

  const chapter = await prisma.orm.public.Chapter.where({ id: chapterId })
    .with(withHomeCourse)
    .first();

  if (chapter?.homeCourse) {
    cacheTag(getCourseCacheTag(chapter.homeCourse.id));
  }

  return toChapterRoute(chapter);
}

async function getCachedLessonHomeRoute(lessonId: string) {
  "use cache";
  cacheLife("catalog");
  cacheTag(getLibraryLessonCacheTag(lessonId));

  const lesson = await prisma.orm.public.Lesson.where({ id: lessonId })
    .select("slug", "visibility")
    .include("homeChapter", (chapter) => chapter.with(withHomeCourse))
    .first();

  const homeChapter = lesson?.homeChapter ?? null;

  if (homeChapter) {
    cacheTag(getLibraryChapterCacheTag(homeChapter.id));
  }

  if (homeChapter?.homeCourse) {
    cacheTag(getCourseCacheTag(homeChapter.homeCourse.id));
  }

  const chapterRoute = lesson?.visibility === "public" ? toChapterRoute(homeChapter) : null;
  return chapterRoute && lesson ? { ...chapterRoute, lessonSlug: lesson.slug } : null;
}

export async function getChapterHomeRoute({
  chapterId,
}: {
  chapterId: string;
}): Promise<ChapterRoute | null> {
  if (!isUuid(chapterId)) {
    return null;
  }

  return getCachedChapterHomeRoute(chapterId);
}

export async function getLessonHomeRoute({
  lessonId,
}: {
  lessonId: string;
}): Promise<LessonRoute | null> {
  if (!isUuid(lessonId)) {
    return null;
  }

  return getCachedLessonHomeRoute(lessonId);
}
