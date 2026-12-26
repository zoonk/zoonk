import "server-only";
import { type TransactionClient, asc } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { isCourseTestKey } from "../../library/lessons/course-test/course-test-identity";
import { isSetAside } from "../lessons/_utils/set-aside";
import { ZOONK_TEAMS_SLUG } from "../zoonk-company";

/** How a lesson somebody writes in their own words says so, from before there is any word in it. */
export const BY_HAND = "byHand";

type CourseAsk = { chapterIds?: readonly string[]; courseId: string };

export type TeachableLesson = {
  chapterId: string;
  /** Nobody asked an AI for it. */
  isByHand: boolean;
  /** Only of a company's own: it sees that one failed, and its people go on without it. */
  isSetAside: boolean;
  isTest: boolean;
  isWritten: boolean;
  minutes: number;
  id: string;
  title: string;
};

export type TeachableCourse = {
  /** The ones it was given, in their order. */
  chapters: { id: string; title: string }[];
  id: string;
  /** One of Zoonk's courses on any subject, whose lessons are written as people get to them. */
  isCatalog: boolean;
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
            columns: { id: true, title: true },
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
                      promptVersion: true,
                      setAsideAt: true,
                      title: true,
                    },
                  },
                },
              },
            },
          },
        },
      },
      organization: { columns: { slug: true } },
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

  const chapters = picked.flatMap((placed) => placed?.chapter ?? []);
  const isCatalog = course.organization?.slug === AI_ORG_SLUG;

  const lessons = chapters
    .flatMap(({ id: chapterId, lessons: placed }) =>
      placed.map(({ lesson }) => ({ chapterId, lesson })),
    )
    // Nobody can have one of Zoonk's written once it was set aside. A company sees that its own failed.
    .filter(({ lesson }) => !isCatalog || lesson.setAsideAt === null)
    // Two chapters may share a lesson, which people take once.
    .filter(
      ({ lesson }, index, all) => all.findIndex((one) => one.lesson.id === lesson.id) === index,
    );

  return {
    chapters: chapters
      .filter(({ id }) => lessons.some(({ chapterId }) => chapterId === id))
      .map(({ id, title }) => ({ id, title })),
    id: course.id,
    isCatalog,
    isOwn: course.organizationId === organizationId,
    language: course.language,
    lessons: lessons.map(
      ({
        chapterId,
        lesson: {
          contentStatus,
          estimatedMinutes,
          id,
          identityKey,
          promptVersion,
          setAsideAt,
          title,
        },
      }) => ({
        chapterId,
        id,
        isByHand: promptVersion === BY_HAND,
        isSetAside: isSetAside({ contentStatus, setAsideAt }),
        isTest: isCourseTestKey(identityKey),
        isWritten: contentStatus === "completed",
        minutes: estimatedMinutes,
        title,
      }),
    ),
    title: course.title,
  };
}

/** Enough that whoever does a few in a row never waits for one, and few enough to lose if they stop. */
export const LESSONS_AHEAD = 5;

/**
 * A long course would keep everybody out until its last lesson is written, so it opens with its first chapter,
 * or a few lessons when that's a short one.
 */
export function listFirstLessons({
  chapters: [first],
  lessons,
}: Pick<TeachableCourse, "chapters" | "lessons">): TeachableLesson[] {
  const inFirst = lessons.filter(({ chapterId }) => chapterId === first?.id).length;
  return lessons.slice(0, Math.max(inFirst, LESSONS_AHEAD));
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
