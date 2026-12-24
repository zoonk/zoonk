import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { type LibraryLessonStatus } from "@/lib/library-lesson-filters";
import { CURRENT_STEPS, isCurrentStep } from "@zoonk/core/library/lessons/lesson-versions";
import { type Filter, and, countRows, likePattern, or, prisma } from "@zoonk/db";
import { normalizeString } from "@zoonk/utils/string";

type LibraryLessonFilter = {
  model?: string;
  promptVersion?: string;
  search?: string;
  status: LibraryLessonStatus;
};

/** Matches the lesson's title, its chapter's or its course's. */
function titleContains(search: string): Filter<"Lesson"> {
  const pattern = likePattern.contains(normalizeString(search));

  return (lesson) =>
    or(
      lesson.normalizedTitle.like(pattern),
      lesson.homeChapter.some((chapter) =>
        or(
          chapter.normalizedTitle.like(pattern),
          chapter.homeCourse.some((course) => course.normalizedTitle.like(pattern)),
        ),
      ),
    );
}

/**
 * Screens carry the content's provenance (the lesson row's own is its outline), so the model and
 * prompt filters match lessons by their current screens.
 */
function matchingLessons({ model, promptVersion, search, status }: LibraryLessonFilter) {
  const hasProvenanceFilter = Boolean(model ?? promptVersion);

  return prisma.orm.public.Lesson.with(
    (lessons) => status === "setAside" && lessons.where((lesson) => lesson.setAsideAt.isNotNull()),
  )
    .with(
      (lessons) =>
        status !== "all" &&
        status !== "setAside" &&
        lessons.where({ contentStatus: status, setAsideAt: null }),
    )
    .with(
      (lessons) =>
        hasProvenanceFilter &&
        lessons.where((lesson) =>
          lesson.steps.some((step, tools) =>
            and(
              isCurrentStep(step, tools),
              ...(model === undefined ? [] : [step.model.eq(model)]),
              ...(promptVersion === undefined ? [] : [step.promptVersion.eq(promptVersion)]),
            ),
          ),
        ),
    )
    .with((lessons) => search && lessons.where(titleContains(search)));
}

/** Counted for the page's lessons in one query each. */
async function countLessonRows(lessonIds: string[]) {
  const [chapters, steps] = await Promise.all([
    prisma.orm.public.ChapterLesson.where((place) => place.lessonId.in(lessonIds))
      .groupBy("lessonId")
      .aggregate((aggregate) => ({ count: aggregate.count() })),
    prisma.orm.public.Step.where(CURRENT_STEPS)
      .where((step) => step.lessonId.in(lessonIds))
      .groupBy("lessonId")
      .aggregate((aggregate) => ({ count: aggregate.count() })),
  ]);

  const chaptersByLesson = new Map(chapters.map((row) => [row.lessonId, row.count]));
  const stepsByLesson = new Map(steps.map((row) => [row.lessonId, row.count]));

  return (lessonId: string) => ({
    chapters: chaptersByLesson.get(lessonId) ?? 0,
    steps: stepsByLesson.get(lessonId) ?? 0,
  });
}

const cachedListLibraryLessons = cacheAdminData(
  async (
    limit: number,
    offset: number,
    status: LibraryLessonStatus,
    search?: string,
    model?: string,
    promptVersion?: string,
  ) => {
    const matching = matchingLessons({ model, promptVersion, search, status });

    const [lessons, total] = await Promise.all([
      matching
        .orderBy([(lesson) => lesson.updatedAt.desc(), (lesson) => lesson.id.desc()])
        .offset(offset)
        .limit(limit)
        .select(
          "contentStatus",
          "id",
          "language",
          "level",
          "setAsideAt",
          "title",
          "updatedAt",
          "visibility",
        )
        .include("homeChapter", (chapter) =>
          chapter
            .select("id", "title")
            .include("homeCourse", (course) => course.select("id", "title")),
        )
        .include("steps", (steps) =>
          steps
            .where(CURRENT_STEPS)
            .orderBy((step) => step.position.asc())
            .limit(1)
            .select("generatedAt", "model", "promptVersion", "runId"),
        )
        .all(),
      countRows(matching),
    ]);

    const counts = await countLessonRows(lessons.map((lesson) => lesson.id));

    return { lessons: lessons.map((lesson) => ({ ...lesson, _count: counts(lesson.id) })), total };
  },
);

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
