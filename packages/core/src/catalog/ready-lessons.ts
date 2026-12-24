import "server-only";
import { type Course, and, getOpenCourseWhere, likePattern, or, prisma } from "@zoonk/db";
import { getLanguageFlagCode } from "@zoonk/utils/language-flags";
import { getContentLocale } from "@zoonk/utils/locale";
import { normalizeString } from "@zoonk/utils/string";
import { cacheLife, cacheTag } from "next/cache";
import {
  COURSE_LIST_CACHE_TAG,
  getCourseCurriculumCacheTag,
  getLibraryLessonCacheTag,
} from "../cache/tags";
import { getOwnedGoal } from "../learner/get-owned-goal";
import { startableLessonWhere } from "../lesson-player/_utils/lesson-rows";
import { goalOpeningSkillSchema } from "../library/curriculum/opening-graph";
import {
  type ReadyLesson,
  type ReadyLessonsPage,
  type ReadyLessonsQuery,
  readReadyCursor,
  writeReadyCursor,
} from "./ready-lesson-contract";
import { findSampleStart, listPopularOpenings } from "./sample-lessons";

const PAGE_SIZE = 12;

type PageCourse = Pick<Course, "format" | "id" | "normalizedTitle" | "targetLanguage" | "title">;

function toKind({ format }: Pick<Course, "format">): ReadyLesson["kind"] {
  if (format === "language" || format === "exam") {
    return format;
  }

  return "learn";
}

async function toReadyLessons(courses: readonly PageCourse[]): Promise<ReadyLesson[]> {
  const starts = await Promise.all(
    courses.map(async (course) => ({
      course,
      start: await findSampleStart({ courseId: course.id, kind: toKind(course) }),
    })),
  );

  cacheTag(
    ...courses.map(({ id }) => getCourseCurriculumCacheTag(id)),
    ...starts.flatMap(({ start }) => (start ? [getLibraryLessonCacheTag(start.lesson.id)] : [])),
  );

  const lessonIds = starts.flatMap(({ start }) => start?.lesson.id ?? []);

  const startable = await prisma.orm.public.Lesson.where((row, tools) =>
    and(startableLessonWhere(null)(row, tools), row.id.in(lessonIds)),
  )
    .select("id")
    .all();

  const written = new Set(startable.map(({ id }) => id));

  return starts.flatMap(({ course, start }) =>
    start && written.has(start.lesson.id)
      ? [
          {
            course: {
              id: course.id,
              languageFlag: course.targetLanguage && getLanguageFlagCode(course.targetLanguage),
              targetLanguage: course.targetLanguage,
              title: course.title,
            },
            kind: toKind(course),
            lesson: { id: start.lesson.id, title: start.lesson.title },
          },
        ]
      : [],
  );
}

/** One page of courses in title order, after the cursor, leaving out the popular ones already shown. */
async function loadReadyPage({
  cursor,
  language,
  leftOut,
  query,
}: {
  cursor: string | null;
  language: string;
  leftOut: readonly string[];
  query: string | null;
}): Promise<ReadyLessonsPage> {
  "use cache";
  cacheLife("catalog");
  cacheTag(COURSE_LIST_CACHE_TAG);

  const after = cursor ? readReadyCursor(cursor) : null;

  const courses = await prisma.orm.public.Course.where(getOpenCourseWhere())
    .where({ audience: null, country: null, language, visibility: "public" })
    .where((course) => course.id.notIn([...leftOut]))
    .with(
      (entry) =>
        query && entry.where((course) => course.normalizedTitle.like(likePattern.contains(query))),
    )
    .with(
      (entry) =>
        after &&
        entry.where((course) =>
          or(
            course.normalizedTitle.gt(after.title),
            and(course.id.gt(after.id), course.normalizedTitle.eq(after.title)),
          ),
        ),
    )
    .orderBy([(row) => row.normalizedTitle.asc(), (row) => row.id.asc()])
    .limit(PAGE_SIZE + 1)
    .select("format", "id", "normalizedTitle", "targetLanguage", "title")
    .all();

  const page = courses.slice(0, PAGE_SIZE);
  const last = page.at(-1);

  return {
    lessons: await toReadyLessons(page),
    nextCursor:
      courses.length > PAGE_SIZE && last
        ? writeReadyCursor({ id: last.id, title: last.normalizedTitle })
        : null,
  };
}

/** A goal's own course is being written for it: the course its plan or its lesson 1 follows. */
function isOwnCourse(
  goal: { openingSkill: unknown; primaryCourseId: string | null; targetLanguage: string | null },
  { course }: ReadyLesson,
): boolean {
  const opening = goalOpeningSkillSchema.safeParse(goal.openingSkill).data;

  return (
    course.id === goal.primaryCourseId ||
    course.id === opening?.course.id ||
    (course.targetLanguage !== null && course.targetLanguage === goal.targetLanguage)
  );
}

type Keep = (lesson: ReadyLesson) => boolean;

/** Reads on past pages with nothing to play, so a page is empty only when it's the last. */
async function loadPlayablePage({
  keep,
  ...page
}: Parameters<typeof loadReadyPage>[0] & { keep: Keep }): Promise<ReadyLessonsPage> {
  const read = await loadReadyPage(page);
  const lessons = read.lessons.filter((lesson) => keep(lesson));

  return lessons.length > 0 || !read.nextCursor
    ? { lessons, nextCursor: read.nextCursor }
    : loadPlayablePage({ ...page, cursor: read.nextCursor, keep });
}

async function loadReadyLessons({
  cursor,
  keep,
  language,
  query,
}: Omit<ReadyLessonsQuery, "goalId"> & { keep: Keep }): Promise<ReadyLessonsPage> {
  const locale = getContentLocale(language) ?? language;
  const words = query ? normalizeString(query) : null;
  const popular = words ? [] : await listPopularOpenings(locale);

  const page = await loadPlayablePage({
    cursor: cursor ?? null,
    keep,
    language: locale,
    leftOut: popular.map(({ course }) => course.id),
    query: words,
  });

  return {
    ...page,
    lessons: cursor ? page.lessons : [...popular.filter((lesson) => keep(lesson)), ...page.lessons],
  };
}

export type ReadyLessonsResult =
  | (ReadyLessonsPage & { status: "ready" })
  | { status: "notFound" | "unauthorized" };

/**
 * Lessons anyone can play at once, guests and visitors included. With a goal, it must be the
 * signed-in learner's, and its own course is left out. Reading starts nothing.
 */
export async function listReadyLessons({
  goalId,
  ...input
}: ReadyLessonsQuery): Promise<ReadyLessonsResult> {
  if (!goalId) {
    return { ...(await loadReadyLessons({ ...input, keep: () => true })), status: "ready" };
  }

  const owned = await getOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const keep: Keep = (lesson) => !isOwnCourse(owned.goal, lesson);
  return { ...(await loadReadyLessons({ ...input, keep })), status: "ready" };
}
