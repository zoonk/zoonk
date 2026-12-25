import "server-only";
import { db, getListedCourseWhere } from "@zoonk/db";
import { cacheLife, cacheTag } from "next/cache";
import { COURSE_LIST_CACHE_TAG } from "../cache/tags";
import { WITH_READY_LESSON } from "../library/official-units/place-course";

/** Zoonk's own catalog is written for grown readers. Younger grades get what's written for their curriculum. */
const GROWN_READERS_FROM = 15;
const MOST_OTHERS = 24;

export function readsWholeCatalog(age: number): boolean {
  return age >= GROWN_READERS_FROM;
}

export type OfficialCourse = {
  curriculumId: string;
  gradeKey: string;
  id: string;
  lessons: number;
  subjectKey: string;
};

const WITH_LESSONS = {
  courseChapters: {
    columns: {},
    with: { chapter: { columns: {}, with: { lessons: { columns: { lessonId: true } } } } },
  },
} as const;

function countLessons(course: {
  courseChapters: { chapter: { lessons: readonly unknown[] } }[];
}): number {
  return course.courseChapters.reduce((sum, { chapter }) => sum + chapter.lessons.length, 0);
}

/** The courses written for one grade by its official curricula, by their rows in the shared library. */
export async function listOfficialCourses({
  curriculumIds,
  gradeKey,
  language,
}: {
  curriculumIds: string[];
  gradeKey: string;
  language: string;
}): Promise<OfficialCourse[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(COURSE_LIST_CACHE_TAG);

  const courses = await db.query.courses.findMany({
    columns: { curriculumId: true, gradeKey: true, id: true, subjectKey: true },
    where: {
      ...WITH_READY_LESSON,
      curriculumId: { in: curriculumIds },
      gradeKey,
      language,
      userId: { isNull: true },
      visibility: "public",
    },
    with: WITH_LESSONS,
  });

  return courses.flatMap((course) =>
    course.curriculumId && course.subjectKey
      ? [
          {
            curriculumId: course.curriculumId,
            gradeKey,
            id: course.id,
            lessons: countLessons(course),
            subjectKey: course.subjectKey,
          },
        ]
      : [],
  );
}

export type OtherCourse = { id: string; imageUrl: string | null; lessons: number; title: string };

/** Zoonk's own courses in a school's language, the longest first. */
export async function listOtherCourses(language: string): Promise<OtherCourse[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(COURSE_LIST_CACHE_TAG);

  const courses = await db.query.courses.findMany({
    columns: { id: true, imageUrl: true, title: true },
    where: getListedCourseWhere({
      curriculumId: { isNull: true },
      format: "core",
      language,
      stage: { isNull: true },
      targetLanguage: { isNull: true },
    }),
    with: WITH_LESSONS,
  });

  return courses
    .map((course) => ({
      id: course.id,
      imageUrl: course.imageUrl,
      lessons: countLessons(course),
      title: course.title,
    }))
    .filter(({ lessons }) => lessons > 0)
    .toSorted((a, b) => b.lessons - a.lessons)
    .slice(0, MOST_OTHERS);
}

/** A course a school may give, read before the change that gives it. */
export async function readSchoolCourse(id: string) {
  return db.query.courses
    .findFirst({
      columns: {
        curriculumId: true,
        gradeKey: true,
        isPublished: true,
        subjectKey: true,
        title: true,
      },
      where: {
        id,
        organization: { kind: "brand" },
        userId: { isNull: true },
        visibility: "public",
      },
    })
    .then((row) => row ?? null);
}

/** Names of the courses a class has beside its place's subjects. */
export async function getCourseTitles(ids: string[]): Promise<Record<string, string>> {
  "use cache";
  cacheLife("catalog");
  cacheTag(COURSE_LIST_CACHE_TAG);

  const courses = await db.query.courses.findMany({
    columns: { id: true, title: true },
    where: { id: { in: [...ids] } },
  });

  return Object.fromEntries(courses.map(({ id, title }) => [id, title]));
}
