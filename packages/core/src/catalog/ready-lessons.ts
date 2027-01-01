import "server-only";
import { type Course, type Filter, asc, db, getOpenCourseWhere } from "@zoonk/db";
import { escapeLike } from "@zoonk/db/utils";
import { getLanguageFlagCode } from "@zoonk/utils/language-flags";
import { getContentLocale } from "@zoonk/utils/locale";
import { normalizeString } from "@zoonk/utils/string";
import { cacheLife, cacheTag } from "next/cache";
import {
  COURSE_LIST_CACHE_TAG,
  getCourseCurriculumCacheTag,
  getLibraryLessonCacheTag,
} from "../cache/tags";
import { inDefaultScript } from "../language/reading-script/in-default-script";
import { getOwnedGoal } from "../learner/get-owned-goal";
import { startableLessonWhere } from "../lesson-player/_utils/lesson-rows";
import { goalOpeningSkillSchema } from "../library/curriculum/opening-graph";
import {
  READY_LESSON_KINDS,
  type ReadyLesson,
  type ReadyLessonsPage,
  type ReadyLessonsQuery,
  readReadyCursor,
  writeReadyCursor,
} from "./ready-lesson-contract";
import { findSampleStarts, listPopularOpenings } from "./sample-lessons";

const PAGE_SIZE = 12;

type PageCourse = Pick<Course, "format" | "id" | "normalizedTitle" | "targetLanguage" | "title">;

function toKind({ format }: Pick<Course, "format">): ReadyLesson["kind"] {
  if (format === "language" || format === "exam") {
    return format;
  }

  return "learn";
}

/** The courses `toKind` gives a kind. */
const OF_KIND: Record<ReadyLesson["kind"], Filter<"courses">> = {
  exam: { format: "exam" },
  language: { format: "language" },
  learn: { format: { notIn: ["exam", "language"] } },
};

/** Finds too much: any written lesson of the course can match, and its row shows only the first. */
function mayMatch(query: string): Filter<"courses"> {
  const normalizedTitle = { like: `%${escapeLike(query)}%` };
  const lesson = { ...startableLessonWhere(null), normalizedTitle };

  return { OR: [{ normalizedTitle }, { courseChapters: { chapter: { lessons: { lesson } } } }] };
}

async function toReadyLessons({
  courses,
  query,
}: {
  courses: readonly PageCourse[];
  query: string | null;
}): Promise<ReadyLesson[]> {
  const byKind = await Promise.all(
    READY_LESSON_KINDS.map((kind) =>
      findSampleStarts({
        courseIds: courses.filter((course) => toKind(course) === kind).map(({ id }) => id),
        kind,
      }),
    ),
  );

  const starts = new Map(byKind.flatMap((found) => [...found]));
  const lessonIds = [...starts.values()].map(({ id }) => id);

  cacheTag(
    ...courses.map(({ id }) => getCourseCurriculumCacheTag(id)),
    ...lessonIds.map((id) => getLibraryLessonCacheTag(id)),
  );

  const startable = await db.query.lessons.findMany({
    columns: { id: true },
    where: { AND: [startableLessonWhere(null), { id: { in: lessonIds } }] },
  });

  const written = new Set(startable.map(({ id }) => id));

  const isFound = (course: PageCourse, lesson: ReadyLesson["lesson"]) =>
    !query ||
    course.normalizedTitle.includes(query) ||
    normalizeString(lesson.title).includes(query);

  return courses.flatMap((course) => {
    const lesson = starts.get(course.id);

    return lesson && written.has(lesson.id) && isFound(course, lesson)
      ? [
          inDefaultScript(
            {
              course: {
                id: course.id,
                languageFlag: course.targetLanguage && getLanguageFlagCode(course.targetLanguage),
                targetLanguage: course.targetLanguage,
                title: course.title,
              },
              kind: toKind(course),
              lesson,
            },
            course.targetLanguage,
          ),
        ]
      : [];
  });
}

/** One page of courses in title order, after the cursor, leaving out the popular ones already shown. */
async function loadReadyPage({
  cursor,
  kind,
  language,
  leftOut,
  query,
}: {
  cursor: string | null;
  kind: ReadyLesson["kind"] | null;
  language: string;
  leftOut: readonly string[];
  query: string | null;
}): Promise<ReadyLessonsPage> {
  "use cache";

  if (query) {
    // No tag here expires when another course's matching lesson is written.
    cacheLife("hours");
  } else {
    cacheLife("catalog");
  }

  cacheTag(COURSE_LIST_CACHE_TAG);

  const after = cursor ? readReadyCursor(cursor) : null;

  const courses = await db.query.courses.findMany({
    columns: { format: true, id: true, normalizedTitle: true, targetLanguage: true, title: true },
    limit: PAGE_SIZE + 1,
    orderBy: (row) => [asc(row.normalizedTitle), asc(row.id)],
    where: getOpenCourseWhere({
      audience: { isNull: true },
      country: { isNull: true },
      id: { notIn: [...leftOut] },
      language,
      visibility: "public",
      ...(kind && OF_KIND[kind]),
      ...(query && { AND: [mayMatch(query)] }),
      ...(after && {
        OR: [
          { normalizedTitle: { gt: after.title } },
          { id: { gt: after.id }, normalizedTitle: after.title },
        ],
      }),
    }),
  });

  const page = courses.slice(0, PAGE_SIZE);
  const last = page.at(-1);

  return {
    lessons: await toReadyLessons({ courses: page, query }),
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
  kind,
  language,
  query,
}: Omit<ReadyLessonsQuery, "goalId"> & { keep: Keep }): Promise<ReadyLessonsPage> {
  const locale = getContentLocale(language) ?? language;
  const words = query ? normalizeString(query) : null;
  const popular = words ? [] : await listPopularOpenings(locale);

  const page = await loadPlayablePage({
    cursor: cursor ?? null,
    keep,
    kind: kind ?? null,
    language: locale,
    leftOut: popular.map(({ course }) => course.id),
    query: words,
  });

  const opening = popular.filter((lesson) => keep(lesson) && (!kind || lesson.kind === kind));

  return { ...page, lessons: cursor ? page.lessons : [...opening, ...page.lessons] };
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
