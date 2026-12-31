import "server-only";
import { db, getListedCourseWhere } from "@zoonk/db";
import { AI_ORG_SLUG } from "@zoonk/utils/org";
import { cacheLife, cacheTag } from "next/cache";
import { COURSE_LIST_CACHE_TAG } from "../cache/tags";
import { type LessonIcon } from "../library/icons/lesson-icon-contract";
import { loadLessonCovers } from "../library/lessons/lesson-covers";

/** Zoonk's own catalog is written for grown readers. Younger grades get what's written for their curriculum. */
const GROWN_READERS_FROM = 15;
const MOST_OTHERS = 24;

export function readsWholeCatalog(age: number): boolean {
  return age >= GROWN_READERS_FROM;
}

const WITH_LESSONS = {
  courseChapters: {
    columns: {},
    orderBy: { position: "asc" },
    with: {
      chapter: {
        columns: {},
        with: { lessons: { columns: { lessonId: true }, orderBy: { position: "asc" } } },
      },
    },
  },
} as const;

function listLessonIds({
  courseChapters,
}: {
  courseChapters: { chapter: { lessons: { lessonId: string }[] } }[];
}): string[] {
  return courseChapters.flatMap(({ chapter }) => chapter.lessons.map(({ lessonId }) => lessonId));
}

export type OtherCourse = {
  categories: string[];
  id: string;
  imageUrl: string | null;
  lessons: number;
  /** Its first lesson's. */
  picture: LessonIcon | null;
  title: string;
};

/** Zoonk's own courses in a school's language, the longest first. No company's, and none made for teachers. */
export async function listOtherCourses(language: string): Promise<OtherCourse[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(COURSE_LIST_CACHE_TAG);

  const courses = await db.query.courses.findMany({
    columns: { id: true, imageUrl: true, title: true },
    where: getListedCourseWhere({
      AND: [{ organization: { slug: AI_ORG_SLUG } }],
      curriculumId: { isNull: true },
      format: "core",
      isTraining: false,
      language,
      stage: { isNull: true },
      targetLanguage: { isNull: true },
    }),
    with: { ...WITH_LESSONS, categories: { columns: { category: true } } },
  });

  const longest = courses
    .map((course) => ({ ...course, lessonIds: listLessonIds(course) }))
    .filter(({ lessonIds }) => lessonIds.length > 0)
    .toSorted((a, b) => b.lessonIds.length - a.lessonIds.length)
    .slice(0, MOST_OTHERS);

  const covers = await loadLessonCovers({
    lessonIds: longest.flatMap(({ lessonIds }) => lessonIds.slice(0, 1)),
  });

  return longest.map(({ categories, id, imageUrl, lessonIds, title }) => ({
    categories: categories.map(({ category }) => category),
    id,
    imageUrl,
    lessons: lessonIds.length,
    picture: covers.get(lessonIds[0] ?? "")?.picture ?? null,
    title,
  }));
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
