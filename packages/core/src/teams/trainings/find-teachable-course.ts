import "server-only";
import { type TransactionClient, asc } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { isCourseTestKey } from "../../library/lessons/course-test/course-test-identity";
import { ZOONK_TEAMS_SLUG } from "../zoonk-company";

type CourseAsk = { chapterIds?: readonly string[]; courseId: string };

export type TeachableLesson = {
  isTest: boolean;
  isWritten: boolean;
  minutes: number;
  id: string;
  title: string;
};

export type TeachableCourse = {
  id: string;
  isOwn: boolean;
  language: string;
  lessons: TeachableLesson[];
  title: string;
};

function findCourses(
  db: TransactionClient,
  { courseIds, organizationId }: { courseIds: string[]; organizationId: string },
) {
  return db.query.courses.findMany({
    where: {
      OR: [
        { organizationId },
        { organization: { slug: ZOONK_TEAMS_SLUG } },
        { isPublished: true, organization: { slug: AI_ORG_SLUG }, visibility: "public" },
      ],
      archivedAt: { isNull: true },
      id: { in: [...courseIds] },
      targetLanguage: { isNull: true },
      userId: { isNull: true },
    },
    with: {
      courseChapters: {
        orderBy: (row) => [asc(row.level), asc(row.position)],
        with: {
          chapter: {
            columns: {},
            with: {
              lessons: {
                columns: {},
                orderBy: { position: "asc" },
                with: {
                  lesson: {
                    columns: {
                      contentStatus: true,
                      estimatedMinutes: true,
                      id: true,
                      identityKey: true,
                      title: true,
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
  });
}

type FoundCourse = Awaited<ReturnType<typeof findCourses>>[number];

function toTeachable(
  course: FoundCourse,
  { chapterIds = [], organizationId }: Pick<CourseAsk, "chapterIds"> & { organizationId: string },
): TeachableCourse | null {
  const byId = new Map(course.courseChapters.map((placed) => [placed.chapterId, placed]));

  const picked =
    chapterIds.length > 0 ? chapterIds.map((id) => byId.get(id)) : course.courseChapters;

  if (picked.includes(undefined)) {
    return null;
  }

  return {
    id: course.id,
    isOwn: course.organizationId === organizationId,
    language: course.language,
    lessons: picked.flatMap((placed) =>
      (placed?.chapter.lessons ?? []).map(
        ({ lesson: { contentStatus, estimatedMinutes, id, identityKey, title } }) => ({
          id,
          isTest: isCourseTestKey(identityKey),
          isWritten: contentStatus === "completed",
          minutes: estimatedMinutes,
          title,
        }),
      ),
    ),
    title: course.title,
  };
}

export async function findTeachableCourses(
  db: TransactionClient,
  { asked, organizationId }: { asked: readonly CourseAsk[]; organizationId: string },
): Promise<(TeachableCourse | null)[]> {
  const courseIds = [...new Set(asked.map(({ courseId }) => courseId))];
  const courses = courseIds.length > 0 ? await findCourses(db, { courseIds, organizationId }) : [];
  const byId = new Map(courses.map((course) => [course.id, course]));

  return asked.map(({ chapterIds, courseId }) => {
    const course = byId.get(courseId);
    return course ? toTeachable(course, { chapterIds, organizationId }) : null;
  });
}

/**
 * Its own, one of ours for every company, or one of Zoonk's library. Never another company's, a person's, or
 * one that teaches a language. Null for any other id, or when a chapter isn't one of its own. A course id is
 * a claim wherever it comes from, so this is asked when a training names one and again whenever a lesson
 * opens.
 */
export async function findTeachableCourse(
  db: TransactionClient,
  { organizationId, ...ask }: CourseAsk & { organizationId: string },
): Promise<TeachableCourse | null> {
  const [course = null] = await findTeachableCourses(db, { asked: [ask], organizationId });
  return course;
}
