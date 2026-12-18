import "server-only";
import { type Course, getPublishedCourseWhere, prisma } from "@zoonk/db";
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
} from "./ready-lesson-contract";
import { findSampleStart, listPopularOpenings } from "./sample-lessons";

const PAGE_SIZE = 12;

type PageCourse = Pick<Course, "format" | "id" | "normalizedTitle" | "targetLanguage" | "title">;

type Cursor = { id: string; title: string };

function readCursor(cursor: string | undefined): Cursor | null {
  if (!cursor) {
    return null;
  }

  const [title, id] = Buffer.from(cursor, "base64url").toString("utf8").split("\n");
  return title !== undefined && id ? { id, title } : null;
}

function writeCursor({ id, normalizedTitle }: PageCourse): string {
  return Buffer.from(`${normalizedTitle}\n${id}`, "utf8").toString("base64url");
}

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

  const startable = await prisma.lesson.findMany({
    select: { id: true },
    where: { AND: [startableLessonWhere(null), { id: { in: lessonIds } }] },
  });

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

  const after = readCursor(cursor ?? undefined);

  const courses = await prisma.course.findMany({
    orderBy: [{ normalizedTitle: "asc" }, { id: "asc" }],
    select: { format: true, id: true, normalizedTitle: true, targetLanguage: true, title: true },
    take: PAGE_SIZE + 1,
    where: getPublishedCourseWhere({
      audience: null,
      country: null,
      id: { notIn: [...leftOut] },
      language,
      visibility: "public",
      ...(query && { normalizedTitle: { contains: query } }),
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
    lessons: await toReadyLessons(page),
    nextCursor: courses.length > PAGE_SIZE && last ? writeCursor(last) : null,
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

async function loadReadyLessons({
  cursor,
  language,
  query,
}: Omit<ReadyLessonsQuery, "goalId">): Promise<ReadyLessonsPage> {
  const locale = getContentLocale(language) ?? language;
  const words = query ? normalizeString(query) : null;
  const popular = words ? [] : await listPopularOpenings(locale);

  const page = await loadReadyPage({
    cursor: cursor ?? null,
    language: locale,
    leftOut: popular.map(({ course }) => course.id),
    query: words,
  });

  return { ...page, lessons: cursor ? page.lessons : [...popular, ...page.lessons] };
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
    return { ...(await loadReadyLessons(input)), status: "ready" };
  }

  const owned = await getOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const page = await loadReadyLessons(input);

  return {
    ...page,
    lessons: page.lessons.filter((lesson) => !isOwnCourse(owned.goal, lesson)),
    status: "ready",
  };
}
