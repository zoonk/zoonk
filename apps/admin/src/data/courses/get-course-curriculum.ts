import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { asc, count, db, inArray, tables } from "@zoonk/db";

/** A relation `totals` would count every chapter's and lesson's places, not only these. */
async function countPlaces({
  chapterIds,
  lessonIds,
}: {
  chapterIds: string[];
  lessonIds: string[];
}) {
  const [chapterPlaces, lessonPlaces] = await Promise.all([
    db
      .select({ chapterId: tables.courseChapters.chapterId, courses: count() })
      .from(tables.courseChapters)
      .where(inArray(tables.courseChapters.chapterId, chapterIds))
      .groupBy(tables.courseChapters.chapterId),
    db
      .select({ chapters: count(), lessonId: tables.chapterLessons.lessonId })
      .from(tables.chapterLessons)
      .where(inArray(tables.chapterLessons.lessonId, lessonIds))
      .groupBy(tables.chapterLessons.lessonId),
  ]);

  return {
    chaptersByLesson: new Map(lessonPlaces.map((row) => [row.lessonId, row.chapters])),
    coursesByChapter: new Map(chapterPlaces.map((row) => [row.chapterId, row.courses])),
  };
}

export async function getCourseCurriculum(courseId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const placements = await db.query.courseChapters.findMany({
    orderBy: (row) => [asc(row.level), asc(row.position)],
    where: { courseId },
    with: {
      chapter: {
        columns: { id: true, outlineStatus: true, title: true, visibility: true },
        with: {
          homeCourse: { columns: { id: true, title: true } },
          lessons: {
            columns: { position: true },
            orderBy: { position: "asc" },
            with: {
              lesson: {
                columns: { contentStatus: true, homeChapterId: true, id: true, title: true },
              },
            },
          },
        },
      },
    },
  });

  const { chaptersByLesson, coursesByChapter } = await countPlaces({
    chapterIds: placements.map((placement) => placement.chapter.id),
    lessonIds: [
      ...new Set(
        placements.flatMap((placement) => placement.chapter.lessons.map((row) => row.lesson.id)),
      ),
    ],
  });

  return placements.map((placement) => ({
    ...placement,
    chapter: {
      ...placement.chapter,
      lessons: placement.chapter.lessons.map((row) => ({
        ...row,
        lesson: { ...row.lesson, totals: { chapters: chaptersByLesson.get(row.lesson.id) ?? 0 } },
      })),
      totals: { courses: coursesByChapter.get(placement.chapter.id) ?? 0 },
    },
  }));
}

export type CourseCurriculumChapter = Awaited<ReturnType<typeof getCourseCurriculum>>[number];
