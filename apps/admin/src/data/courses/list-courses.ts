import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { and, countRows, likePattern, prisma } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";

function matchingCourses(search?: string) {
  return prisma.orm.public.Course.with(
    (courses) =>
      search &&
      courses.where((course) =>
        course.normalizedTitle.like(likePattern.contains(normalizeString(search))),
      ),
  );
}

function findCourses({
  limit,
  offset,
  search,
}: {
  limit: number;
  offset: number;
  search?: string;
}) {
  return matchingCourses(search)
    .orderBy((course) => course.createdAt.desc())
    .offset(offset)
    .limit(limit)
    .include("courseChapters", (placements) => placements.select("chapterId"))
    .include("organization")
    .all();
}

type CourseWithOutline = Awaited<ReturnType<typeof findCourses>>[number];

export type ListedCourse = Omit<CourseWithOutline, "courseChapters"> & {
  chapterCount: number;
  writtenLessonCount: number;
};

async function cachedListCourses(limit: number, offset: number, search?: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const [courses, total] = await Promise.all([
    findCourses({ limit, offset, search }),
    countRows(matchingCourses(search)),
  ]);

  const writtenLessons = await countWrittenLessons(
    courses.flatMap((course) => course.courseChapters.map((placement) => placement.chapterId)),
  );

  return { courses: courses.map((course) => addOutlineCounts(course, writtenLessons)), total };
}

/** Counted for the page's chapters in one query. */
async function countWrittenLessons(chapterIds: string[]): Promise<Map<string, number>> {
  const counts = await prisma.orm.public.ChapterLesson.where((placement) =>
    and(
      placement.chapterId.in([...new Set(chapterIds)]),
      placement.lesson.some({ contentStatus: "completed" }),
    ),
  )
    .groupBy("chapterId")
    .aggregate((aggregate) => ({ lessons: aggregate.count() }));

  return new Map(counts.map((row) => [row.chapterId, row.lessons]));
}

export async function listCourses(params: { limit: number; offset: number; search?: string }) {
  return cachedListCourses(params.limit, params.offset, params.search);
}

/** A lesson shared by two chapters of the same course counts twice, as learners see it in the outline. */
function addOutlineCounts(
  course: CourseWithOutline,
  writtenLessons: Map<string, number>,
): ListedCourse {
  const { courseChapters, ...courseFields } = course;

  const writtenLessonCount = courseChapters.reduce(
    (total, placement) => total + (writtenLessons.get(placement.chapterId) ?? 0),
    0,
  );

  return { ...courseFields, chapterCount: courseChapters.length, writtenLessonCount };
}
