import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma } from "@zoonk/db";

/** A relation `_count` would count every chapter's and lesson's places, not only these. */
async function countPlaces({
  chapterIds,
  lessonIds,
}: {
  chapterIds: string[];
  lessonIds: string[];
}) {
  const [chapterPlaces, lessonPlaces] = await Promise.all([
    prisma.courseChapter.groupBy({
      _count: { courseId: true },
      by: ["chapterId"],
      where: { chapterId: { in: chapterIds } },
    }),
    prisma.chapterLesson.groupBy({
      _count: { chapterId: true },
      by: ["lessonId"],
      where: { lessonId: { in: lessonIds } },
    }),
  ]);

  return {
    chaptersByLesson: new Map(lessonPlaces.map((row) => [row.lessonId, row._count.chapterId])),
    coursesByChapter: new Map(chapterPlaces.map((row) => [row.chapterId, row._count.courseId])),
  };
}

export async function getCourseCurriculum(courseId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const placements = await prisma.courseChapter.findMany({
    include: {
      chapter: {
        select: {
          homeCourse: { select: { id: true, title: true } },
          id: true,
          lessons: {
            orderBy: { position: "asc" },
            select: {
              lesson: {
                select: { contentStatus: true, homeChapterId: true, id: true, title: true },
              },
              position: true,
            },
          },
          outlineStatus: true,
          title: true,
          visibility: true,
        },
      },
    },
    orderBy: [{ level: "asc" }, { position: "asc" }],
    where: { courseId },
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
      _count: { courses: coursesByChapter.get(placement.chapter.id) ?? 0 },
      lessons: placement.chapter.lessons.map((row) => ({
        ...row,
        lesson: { ...row.lesson, _count: { chapters: chaptersByLesson.get(row.lesson.id) ?? 0 } },
      })),
    },
  }));
}

export type CourseCurriculumChapter = Awaited<ReturnType<typeof getCourseCurriculum>>[number];
