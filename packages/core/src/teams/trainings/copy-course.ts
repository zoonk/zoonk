import "server-only";
import { type CourseGetPayload, foundRow, tables, type TransactionClient } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { type SupportedLocale, isValidLocale } from "@zoonk/utils/locale";
import { getAvailableCourseSlug } from "../../library/_utils/available-course-slug";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";

const LESSON = {
  with: {
    dataTables: { columns: { dataTableId: true } },
    sources: { columns: { articles: true, searchTerms: true, sourceId: true } },
    steps: {
      with: {
        optionPictures: { columns: { mediaAssetId: true, optionId: true } },
        sources: { columns: { contentHash: true, sourceId: true } },
      },
      orderBy: { position: "asc" },
      where: CURRENT_STEPS,
    },
  },
} as const;

const COURSE = {
  with: {
    courseChapters: {
      with: {
        chapter: {
          with: { lessons: { with: { lesson: { ...LESSON } }, orderBy: { position: "asc" } } },
        },
      },
      orderBy: { position: "asc" },
    },
  },
} as const;

type Source = CourseGetPayload<{ include: typeof COURSE }>;
type SourceChapter = Source["courseChapters"][number]["chapter"];
type SourceLesson = SourceChapter["lessons"][number]["lesson"];

type Into = { language: string; organizationId: string };

function pickWriter<Row extends Pick<Source, "generatedAt" | "model" | "promptVersion" | "runId">>({
  generatedAt,
  model,
  promptVersion,
  runId,
}: Row): Pick<Row, "generatedAt" | "model" | "promptVersion" | "runId"> {
  return { generatedAt, model, promptVersion, runId };
}

/** One of ours is copied once for each company, so its name in ours names it in theirs. */
function toKey({ organizationId }: Into, identityKey: string): string {
  return `teams-copy:${organizationId}:${identityKey}`;
}

function pairUp<Row extends { identityKey: string }>(
  into: Into,
  { from, saved }: { from: readonly Row[]; saved: readonly { id: string; identityKey: string }[] },
): { id: string; row: Row }[] {
  const byKey = new Map(saved.map(({ id, identityKey }) => [identityKey, id]));

  return from.flatMap((row) => {
    const id = byKey.get(toKey(into, row.identityKey));
    return id ? [{ id, row }] : [];
  });
}

async function copyChapters(
  tx: TransactionClient,
  {
    courseChapters,
    courseId,
    into,
  }: Pick<Source, "courseChapters"> & { courseId: string; into: Into },
): Promise<{ id: string; row: SourceChapter }[]> {
  const from = courseChapters.map(({ chapter }) => chapter);

  const saved = await tx.chapter.createManyAndReturn({
    data: from.map((chapter) => ({
      ...pickWriter(chapter),
      ...into,
      description: chapter.description,
      homeCourseId: courseId,
      identityKey: toKey(into, chapter.identityKey),
      level: chapter.level,
      normalizedTitle: chapter.normalizedTitle,
      objectives: chapter.objectives,
      outlineStatus: chapter.outlineStatus,
      slug: chapter.slug,
      title: chapter.title,
      visibility: "private" as const,
    })),
    select: { id: true, identityKey: true },
  });

  const copies = pairUp(into, { from, saved });
  const idOf = new Map(copies.map(({ id, row }) => [row.id, id]));

  const rows = courseChapters.flatMap(({ chapter, level, position }) => {
    const chapterId = idOf.get(chapter.id);
    return chapterId ? [{ chapterId, courseId, level, position }] : [];
  });

  if (rows.length > 0) {
    await tx.insert(tables.courseChapters).values(rows);
  }

  return copies;
}

async function copyLessons(
  tx: TransactionClient,
  { chapters, into }: { chapters: readonly { id: string; row: SourceChapter }[]; into: Into },
): Promise<{ id: string; row: SourceLesson }[]> {
  const placed = chapters.flatMap(({ id: chapterId, row }) =>
    row.lessons.map(({ lesson, position }) => ({ chapterId, lesson, position })),
  );

  const saved = await tx.lesson.createManyAndReturn({
    data: placed.map(({ chapterId, lesson }) => ({
      ...pickWriter(lesson),
      ...into,
      canDo: lesson.canDo,
      contentStatus: lesson.contentStatus,
      description: lesson.description,
      estimatedMinutes: lesson.estimatedMinutes,
      homeChapterId: chapterId,
      identityKey: toKey(into, lesson.identityKey),
      level: lesson.level,
      normalizedTitle: lesson.normalizedTitle,
      slug: lesson.slug,
      spec: lesson.spec ?? undefined,
      specStatus: lesson.specStatus,
      summary: lesson.summary ?? undefined,
      title: lesson.title,
      visibility: "private" as const,
    })),
    select: { id: true, identityKey: true },
  });

  const copies = pairUp(into, { from: placed.map(({ lesson }) => lesson), saved });
  const idOf = new Map(copies.map(({ id, row }) => [row.id, id]));

  const rows = placed.flatMap(({ chapterId, lesson, position }) => {
    const lessonId = idOf.get(lesson.id);
    return lessonId ? [{ chapterId, lessonId, position }] : [];
  });

  if (rows.length > 0) {
    await tx.insert(tables.chapterLessons).values(rows);
  }

  const rows = copies.flatMap(({ id: lessonId, row }) =>
    row.sources.map((source) => ({ ...source, lessonId })),
  );

  if (rows.length > 0) {
    await tx.insert(tables.lessonSources).values(rows);
  }

  const rows = copies.flatMap(({ id: lessonId, row }) =>
    row.dataTables.map((table) => ({ ...table, lessonId })),
  );

  if (rows.length > 0) {
    await tx.insert(tables.lessonDataTables).values(rows);
  }

  return copies;
}

function toPlace(lessonId: string, position: number): string {
  return `${lessonId}:${position}`;
}

/** A picture is one file however many screens show it, so nothing is drawn again. */
async function copySteps(
  tx: TransactionClient,
  lessons: readonly { id: string; row: SourceLesson }[],
): Promise<void> {
  const from = lessons.flatMap(({ id: lessonId, row }) =>
    row.steps.map((step, position) => ({ lessonId, position, step })),
  );

  const saved = await tx.step.createManyAndReturn({
    data: from.map(({ lessonId, position, step }) => ({
      ...pickWriter(step),
      clipsOwedAt: step.clipsOwedAt,
      content: step.content ?? {},
      contractVersion: step.contractVersion,
      kind: step.kind,
      lessonId,
      marks: step.marks ?? undefined,
      mediaAssetId: step.mediaAssetId,
      pictureAvailableAt: step.pictureAvailableAt,
      position,
      sourceId: step.sourceId,
      sourcePage: step.sourcePage,
    })),
    select: { id: true, lessonId: true, position: true },
  });

  const idAt = new Map(saved.map((step) => [toPlace(step.lessonId, step.position), step.id]));

  const copies = from.flatMap(({ lessonId, position, step }) => {
    const stepId = idAt.get(toPlace(lessonId, position));
    return stepId ? [{ step, stepId }] : [];
  });

  const rows = copies.flatMap(({ step, stepId }) =>
    step.optionPictures.map((picture) => ({ ...picture, stepId })),
  );

  if (rows.length > 0) {
    await tx.insert(tables.stepOptionPictures).values(rows);
  }

  const rows = copies.flatMap(({ step, stepId }) =>
    step.sources.map((source) => ({ ...source, stepId })),
  );

  if (rows.length > 0) {
    await tx.insert(tables.stepSources).values(rows);
  }
}

export type CopiedCourse = {
  courseId: string;
  language: SupportedLocale;
  lessonIds: ReadonlyMap<string, string>;
};

/**
 * Word for word. From then on the two have nothing to do with each other. Null when there's no such course.
 *
 * As many queries for a long course as for a short one, since somebody waits for it.
 */
export async function copyCourse(
  tx: TransactionClient,
  { courseId, organizationId }: { courseId: string; organizationId: string },
): Promise<CopiedCourse | null> {
  const course = await tx.query.courses.findFirst({ ...COURSE, where: { id: courseId } });

  if (!course || course.archivedAt || !isValidLocale(course.language)) {
    return null;
  }

  await lockCourseHome({ homeId: organizationId, transaction: tx });

  const { courseChapters, language, title } = course;
  const into = { language, organizationId };

  const { id } = foundRow(
    await tx
      .insert(tables.courses)
      .values({
        ...pickWriter(course),
        ...into,
        isPublished: false,
        normalizedTitle: course.normalizedTitle,
        outlineStatus: course.outlineStatus,
        slug: await getAvailableCourseSlug(tx, { home: { organizationId }, language, title }),
        title,
        visibility: "private",
      })
      .returning({ id: tables.courses.id }),
  );

  const chapters = await copyChapters(tx, { courseChapters, courseId: id, into });
  const lessons = await copyLessons(tx, { chapters, into });
  await copySteps(tx, lessons);

  return {
    courseId: id,
    language,
    lessonIds: new Map(lessons.map((lesson) => [lesson.row.identityKey, lesson.id])),
  };
}
