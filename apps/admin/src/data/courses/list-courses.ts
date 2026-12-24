import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import {
  type Course,
  type CourseChapter,
  type Filter,
  type Organization,
  count,
  db,
  matching,
  tables,
} from "@zoonk/db";
import { escapeLike } from "@zoonk/db/utils";
import { normalizeString } from "@zoonk/utils/string";

type CourseWithOutline = Course & {
  courseChapters: Pick<CourseChapter, "chapterId">[];
  organization: Organization | null;
};

export type ListedCourse = Omit<CourseWithOutline, "courseChapters"> & {
  chapterCount: number;
  writtenLessonCount: number;
};

async function cachedListCourses(limit: number, offset: number, search?: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const where = search
    ? ({
        normalizedTitle: { like: `%${escapeLike(normalizeString(search))}%` },
      } satisfies Filter<"courses">)
    : undefined;

  const [courses, total] = await Promise.all([
    db.query.courses.findMany({
      limit,
      offset,
      orderBy: { createdAt: "desc" },
      ...(where && { where }),
      with: { courseChapters: { columns: { chapterId: true } }, organization: true },
    }),
    db.$count(tables.courses, where && matching.courses(where)),
  ]);

  const writtenLessons = await countWrittenLessons(
    courses.flatMap((course) => course.courseChapters.map((placement) => placement.chapterId)),
  );

  return { courses: courses.map((course) => addOutlineCounts(course, writtenLessons)), total };
}

/** A relation `totals` would count every chapter's lessons, not only the page's. */
async function countWrittenLessons(chapterIds: string[]): Promise<Map<string, number>> {
  const counts = await db
    .select({ chapterId: tables.chapterLessons.chapterId, lessons: count() })
    .from(tables.chapterLessons)
    .where(
      matching.chapterLessons({
        chapterId: { in: [...new Set(chapterIds)] },
        lesson: { contentStatus: "completed" },
      }),
    )
    .groupBy(tables.chapterLessons.chapterId);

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
