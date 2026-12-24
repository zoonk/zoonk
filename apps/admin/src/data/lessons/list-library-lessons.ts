import "server-only";
import { matchingAny } from "@/data/_utils/matching-any";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { type LibraryLessonStatus } from "@/lib/library-lesson-filters";
import { CURRENT_STEPS } from "@zoonk/core/library/lessons/lesson-versions";
import { type Filter, count, db, desc, inArray, matching, tables } from "@zoonk/db";
import { escapeLike } from "@zoonk/db/utils";
import { normalizeString } from "@zoonk/utils/string";

type LibraryLessonFilter = {
  model?: string;
  promptVersion?: string;
  search?: string;
  status: LibraryLessonStatus;
};

const libraryLessonListInclude = {
  with: {
    homeChapter: {
      columns: { id: true, title: true },
      with: { homeCourse: { columns: { id: true, title: true } } },
    },
    steps: {
      columns: { generatedAt: true, model: true, promptVersion: true, runId: true },
      limit: 1,
      orderBy: { position: "asc" as const },
      where: CURRENT_STEPS,
    },
  },
} as const;

/**
 * Screens carry the content's provenance (the lesson row's own is its outline), so the model and
 * prompt filters match lessons by their current screens.
 */
function buildLibraryLessonWhere({ model, promptVersion, search, status }: LibraryLessonFilter) {
  const containsSearch = search ? { like: `%${escapeLike(normalizeString(search))}%` } : undefined;
  const hasProvenanceFilter = Boolean(model ?? promptVersion);

  return {
    ...(status === "setAside" && { setAsideAt: { isNotNull: true } }),
    ...(status !== "all" &&
      status !== "setAside" && { contentStatus: status, setAsideAt: { isNull: true } }),
    ...(hasProvenanceFilter
      ? {
          steps: {
            ...CURRENT_STEPS,
            ...(model !== undefined && { model }),
            ...(promptVersion !== undefined && { promptVersion }),
          },
        }
      : {}),
    ...(containsSearch
      ? {
          OR: [
            { normalizedTitle: containsSearch },
            { homeChapter: { normalizedTitle: containsSearch } },
            { homeChapter: { homeCourse: { normalizedTitle: containsSearch } } },
          ],
        }
      : {}),
  } satisfies Filter<"lessons">;
}

/** A relation `totals` would count every lesson's rows, not only the page's. */
async function countLessonRows(lessonIds: string[]) {
  const [chapters, steps] = await Promise.all([
    db
      .select({ lessonId: tables.chapterLessons.lessonId, total: count() })
      .from(tables.chapterLessons)
      .where(inArray(tables.chapterLessons.lessonId, lessonIds))
      .groupBy(tables.chapterLessons.lessonId),
    db
      .select({ lessonId: tables.steps.lessonId, total: count() })
      .from(tables.steps)
      .where(matching.steps({ lessonId: { in: lessonIds }, ...CURRENT_STEPS }))
      .groupBy(tables.steps.lessonId),
  ]);

  const chaptersByLesson = new Map(chapters.map((row) => [row.lessonId, row.total]));
  const stepsByLesson = new Map(steps.map((row) => [row.lessonId, row.total]));

  return (lessonId: string) => ({
    chapters: chaptersByLesson.get(lessonId) ?? 0,
    steps: stepsByLesson.get(lessonId) ?? 0,
  });
}

async function cachedListLibraryLessons(
  limit: number,
  offset: number,
  status: LibraryLessonStatus,
  search?: string,
  model?: string,
  promptVersion?: string,
) {
  "use cache: private";
  await requireAdminRouteAccess();

  const where = buildLibraryLessonWhere({ model, promptVersion, search, status });

  const [lessons, total] = await Promise.all([
    db.query.lessons.findMany({
      ...libraryLessonListInclude,
      columns: { spec: false, summary: false },
      limit,
      offset,
      orderBy: (row) => [desc(row.updatedAt), desc(row.id)],
      where,
    }),
    db.$count(tables.lessons, matchingAny(matching.lessons, where)),
  ]);

  const counts = await countLessonRows(lessons.map((lesson) => lesson.id));

  return { lessons: lessons.map((lesson) => ({ ...lesson, totals: counts(lesson.id) })), total };
}

export type ListedLibraryLesson = Awaited<ReturnType<typeof listLibraryLessons>>["lessons"][number];

export async function listLibraryLessons({
  limit,
  model,
  offset,
  promptVersion,
  search,
  status,
}: LibraryLessonFilter & { limit: number; offset: number }) {
  return cachedListLibraryLessons(limit, offset, status, search, model, promptVersion);
}
