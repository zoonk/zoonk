import "server-only";
import { type Chapter, and, asc, db, eq, matching, sql, tables } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheLife, cacheTag } from "next/cache";
import { getCourseCacheTag, getCourseCurriculumCacheTag } from "../../cache/tags";
import { canViewLibraryRow } from "../_utils/library-visibility";
import { getDefaultLessonMinutes } from "../lessons/lesson-minutes";
import { isLessonWritten } from "../lessons/written-lesson";
import { findOutlineChapter } from "../routes/find-outline-route";
import { getLibraryCourse } from "./get-library-course";

type ChapterDetails = Pick<Chapter, "description" | "homeCourseId" | "level" | "objectives">;

const PUBLIC = { visibility: "public" } as const;

/** What a link to a lesson shows, and what its minutes are worked out from. */
export const LESSON_LINK_COLUMNS = {
  contentStatus: true,
  estimatedMinutes: true,
  id: true,
  identityKey: true,
  slug: true,
  targetLanguage: true,
  title: true,
} as const;

function countPublicLessons({ id }: Pick<typeof tables.chapters, "id">) {
  return db.$count(
    tables.chapterLessons,
    and(eq(tables.chapterLessons.chapterId, id), matching.chapterLessons({ lesson: PUBLIC })),
  );
}

function countWrittenLessons({ id }: Pick<typeof tables.chapters, "id">) {
  return db.$count(
    tables.chapterLessons,
    and(
      eq(tables.chapterLessons.chapterId, id),
      matching.chapterLessons({ lesson: { ...PUBLIC, contentStatus: "completed" } }),
    ),
  );
}

async function getCachedCourse(courseId: string) {
  "use cache";
  cacheLife("catalog");
  cacheTag(getCourseCacheTag(courseId));

  return db.query.courses
    .findFirst({
      columns: {
        format: true,
        id: true,
        instrument: true,
        isPublished: true,
        language: true,
        listedAsId: true,
        organizationId: true,
        targetLanguage: true,
        title: true,
        userId: true,
        visibility: true,
      },
      where: { id: courseId },
    })
    .then((row) => row ?? null);
}

export async function getLibraryCourseSummary({ courseId }: { courseId: string }) {
  const course = isUuid(courseId) ? await getCachedCourse(courseId) : null;

  return course && (await canViewLibraryRow({ ...course, ownerId: course.userId }, "course"))
    ? course
    : null;
}

async function listPublicChapters(courseId: string) {
  "use cache";
  cacheLife("catalog");
  cacheTag(getCourseCacheTag(courseId), getCourseCurriculumCacheTag(courseId));

  const placements = await db.query.courseChapters.findMany({
    columns: {},
    orderBy: (row) => [asc(row.level), asc(row.position)],
    where: { chapter: PUBLIC, courseId },
    with: {
      chapter: { columns: { id: true, title: true }, extras: { lessonCount: countPublicLessons } },
    },
  });

  return placements.map(({ chapter }) => chapter);
}

export async function listLibraryCourseChapters({ courseId }: { courseId: string }) {
  const course = await getLibraryCourseSummary({ courseId });

  if (!course) {
    return [];
  }

  if (course.isPublished && course.visibility === "public") {
    return listPublicChapters(courseId);
  }

  const outline = await getLibraryCourse({ courseId });

  return (outline?.levels ?? [])
    .flatMap((band) => band.chapters)
    .map(({ id, lessons, title }) => ({ id, lessonCount: lessons.length, title }));
}

/**
 * One statement for the course's chapters by name and, only for those at this address, what their
 * own page shows: a reused chapter can share its slug with one of the course's own.
 */
async function getCachedPublicChapters({
  chapterSlug,
  courseId,
}: {
  chapterSlug: string;
  courseId: string;
}) {
  "use cache";
  cacheLife("catalog");
  cacheTag(getCourseCacheTag(courseId), getCourseCurriculumCacheTag(courseId));

  return db.query.courses
    .findFirst({
      columns: { id: true, organizationId: true, userId: true, visibility: true },
      where: { ...PUBLIC, id: courseId, isPublished: true },
      with: {
        courseChapters: {
          columns: { level: true },
          orderBy: (row) => [asc(row.level), asc(row.position)],
          where: { chapter: PUBLIC },
          with: {
            chapter: {
              columns: { id: true, slug: true, title: true },
              extras: {
                details: (row) =>
                  sql<ChapterDetails | null>`case when ${row.slug} = ${chapterSlug} then json_build_object('description', ${row.description}, 'homeCourseId', ${row.homeCourseId}, 'level', ${row.level}, 'objectives', ${row.objectives}) end`,
                lessonCount: countPublicLessons,
                writtenCount: countWrittenLessons,
              },
              with: {
                lessons: {
                  columns: {},
                  orderBy: { position: "asc" },
                  where: { chapter: { slug: chapterSlug }, lesson: PUBLIC },
                  with: { lesson: { columns: { ...LESSON_LINK_COLUMNS, homeChapterId: true } } },
                },
              },
            },
          },
        },
        organization: { columns: { slug: true } },
      },
    })
    .then((row) => row ?? null);
}

export async function getPublicCourseChapter({
  chapterSlug,
  courseId,
}: {
  chapterSlug: string;
  courseId: string;
}) {
  const course = await getCachedPublicChapters({ chapterSlug, courseId });

  if (!course) {
    return null;
  }

  // Only a company's academy can close after this read was kept; Zoonk's own library never does.
  const canClose = course.organization?.slug !== AI_ORG_SLUG;

  if (canClose && !(await canViewLibraryRow({ ...course, ownerId: course.userId }, "course"))) {
    return null;
  }

  const chapter = findOutlineChapter({
    chapterSlug,
    chapters: course.courseChapters.flatMap(({ chapter: { details, ...item } }, index) =>
      details ? [{ ...item, ...details, number: index + 1 }] : [],
    ),
    courseId,
  });

  if (!chapter) {
    return { chapter };
  }

  const { lessonCount: _, lessons, number, writtenCount, ...details } = chapter;

  return {
    chapter: {
      ...details,
      isWritten: writtenCount > 0,
      lessons: lessons.map(
        ({ lesson: { contentStatus, identityKey, targetLanguage, ...lesson } }) => ({
          ...lesson,
          estimatedMinutes: getDefaultLessonMinutes({
            estimatedMinutes: lesson.estimatedMinutes,
            identityKey,
            targetLanguage,
          }),
          isWritten: isLessonWritten({ contentStatus }),
        }),
      ),
    },
    chapters: course.courseChapters.map(({ chapter: item, level }) => ({
      band: level,
      id: item.id,
      isWritten: item.writtenCount > 0,
      lessonCount: item.lessonCount,
      slug: item.slug,
      title: item.title,
    })),
    number,
    total: course.courseChapters.length,
  };
}
