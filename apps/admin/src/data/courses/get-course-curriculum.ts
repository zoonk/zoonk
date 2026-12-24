import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { prisma, related } from "@zoonk/db";

/** How many courses hold each chapter, and how many chapters each lesson. */
async function countPlaces({
  chapterIds,
  lessonIds,
}: {
  chapterIds: string[];
  lessonIds: string[];
}) {
  const [chapterPlaces, lessonPlaces] = await Promise.all([
    prisma.orm.public.CourseChapter.where((placement) => placement.chapterId.in(chapterIds))
      .groupBy("chapterId")
      .aggregate((aggregate) => ({ courses: aggregate.count() })),
    prisma.orm.public.ChapterLesson.where((placement) => placement.lessonId.in(lessonIds))
      .groupBy("lessonId")
      .aggregate((aggregate) => ({ chapters: aggregate.count() })),
  ]);

  return {
    chaptersByLesson: new Map(lessonPlaces.map((row) => [row.lessonId, row.chapters])),
    coursesByChapter: new Map(chapterPlaces.map((row) => [row.chapterId, row.courses])),
  };
}

export async function getCourseCurriculum(courseId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const rows = await prisma.orm.public.CourseChapter.where({ courseId })
    .orderBy([(placement) => placement.level.asc(), (placement) => placement.position.asc()])
    .include("chapter", (chapter) =>
      chapter
        .select("id", "outlineStatus", "title", "visibility")
        .include("homeCourse", (course) => course.select("id", "title"))
        .include("lessons", (lessons) =>
          lessons
            .orderBy((placement) => placement.position.asc())
            .select("position")
            .include("lesson", (lesson) =>
              lesson.select("contentStatus", "homeChapterId", "id", "title"),
            ),
        ),
    )
    .all();

  const placements = rows.map((placement) => {
    const chapter = related(placement.chapter);
    const lessons = chapter.lessons.map((row) => ({ ...row, lesson: related(row.lesson) }));
    return { ...placement, chapter: { ...chapter, lessons } };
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
