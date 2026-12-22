import "server-only";
import { type CourseLevel, prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { type BrandRefusal } from "../_utils/brand-actor";
import { getBrandReader } from "../_utils/brand-reader";

export type OutlineLesson = {
  id: string;
  /** Its screens are written. Until then the first person who reaches it starts them. */
  isWritten: boolean;
  title: string;
};

export type OutlineChapter = {
  /** Its place's area and level, which moving chapters keeps. */
  area: string | null;
  id: string;
  lessons: OutlineLesson[];
  level: CourseLevel;
  title: string;
};

export type BrandCourseDetail = {
  chapters: OutlineChapter[];
  id: string;
  /** Its chapters are still being named. */
  isOutlining: boolean;
  teamOnly: boolean;
  title: string;
};

/** One of the company's courses, whole, for its team to put in order. */
export async function getBrandCourse({
  courseId,
  organizationId,
}: {
  courseId: string;
  organizationId?: string;
}): Promise<BrandRefusal | { course: BrandCourseDetail; status: "ready"; subscribed: boolean }> {
  "use cache: private";

  const reader = await getBrandReader(organizationId);

  if (reader.status !== "ready") {
    return reader;
  }

  const course = isUuid(courseId)
    ? await prisma.course.findFirst({
        include: {
          courseChapters: {
            include: {
              chapter: {
                include: {
                  lessons: {
                    include: { lesson: { select: { contentStatus: true, id: true, title: true } } },
                    orderBy: { position: "asc" },
                  },
                },
              },
            },
            orderBy: [{ level: "asc" }, { position: "asc" }],
          },
        },
        where: {
          archivedAt: null,
          id: courseId,
          organizationId: reader.organizationId,
          userId: null,
        },
      })
    : null;

  if (!course) {
    return { status: "notFound" };
  }

  return {
    course: {
      chapters: course.courseChapters.map(({ area, chapter, level }) => ({
        area,
        id: chapter.id,
        lessons: chapter.lessons.map(({ lesson }) => ({
          id: lesson.id,
          isWritten: lesson.contentStatus === "completed",
          title: lesson.title,
        })),
        level,
        title: chapter.title,
      })),
      id: course.id,
      isOutlining: course.outlineStatus === "pending" || course.outlineStatus === "running",
      teamOnly: course.visibility === "private",
      title: course.title,
    },
    status: "ready",
    subscribed: reader.subscribed,
  };
}
