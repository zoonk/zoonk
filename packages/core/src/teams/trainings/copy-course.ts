import "server-only";
import { type CourseGetPayload, type TransactionClient } from "@zoonk/db";
import { lockCourseHome } from "@zoonk/db/course-home";
import { type SupportedLocale, isValidLocale } from "@zoonk/utils/locale";
import { getAvailableCourseSlug } from "../../library/_utils/available-course-slug";

const LESSON = {
  dataTables: { select: { dataTableId: true } },
  sources: { select: { articles: true, searchTerms: true, sourceId: true } },
  steps: {
    include: {
      optionPictures: { select: { mediaAssetId: true, optionId: true } },
      sources: { select: { contentHash: true, sourceId: true } },
    },
    orderBy: { position: "asc" },
    // The screens people see today: an older version and one still being checked stay behind.
    where: { retiredAt: null, staged: false },
  },
} as const;

const COURSE = {
  courseChapters: {
    include: {
      chapter: {
        include: {
          lessons: { include: { lesson: { include: LESSON } }, orderBy: { position: "asc" } },
        },
      },
    },
    orderBy: { position: "asc" },
  },
} as const;

type Source = CourseGetPayload<{ include: typeof COURSE }>;
type SourceChapter = Source["courseChapters"][number]["chapter"];
type SourceLesson = SourceChapter["lessons"][number]["lesson"];

type Into = { language: string; organizationId: string };

/** What says who wrote the words, which a copy keeps. */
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

/** The screens with their pictures. A picture is one file however many screens show it, so nothing is drawn again. */
async function copySteps(
  tx: TransactionClient,
  { lessonId, steps }: { lessonId: string; steps: SourceLesson["steps"] },
): Promise<void> {
  const saved = await tx.step.createManyAndReturn({
    data: steps.map((step, position) => ({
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
    select: { id: true, position: true },
  });

  const idAt = new Map(saved.map(({ id, position }) => [position, id]));

  const at = steps.flatMap((step, position) => {
    const stepId = idAt.get(position);
    return stepId ? [{ step, stepId }] : [];
  });

  await tx.stepOptionPicture.createMany({
    data: at.flatMap(({ step, stepId }) =>
      step.optionPictures.map((picture) => ({ ...picture, stepId })),
    ),
  });

  await tx.stepSource.createMany({
    data: at.flatMap(({ step, stepId }) => step.sources.map((source) => ({ ...source, stepId }))),
  });
}

async function copyLesson(
  tx: TransactionClient,
  { chapterId, into, lesson }: { chapterId: string; into: Into; lesson: SourceLesson },
): Promise<string> {
  const { id } = await tx.lesson.create({
    data: {
      ...pickWriter(lesson),
      canDo: lesson.canDo,
      contentStatus: lesson.contentStatus,
      dataTables: { createMany: { data: lesson.dataTables } },
      description: lesson.description,
      estimatedMinutes: lesson.estimatedMinutes,
      homeChapterId: chapterId,
      identityKey: toKey(into, lesson.identityKey),
      language: into.language,
      level: lesson.level,
      normalizedTitle: lesson.normalizedTitle,
      organizationId: into.organizationId,
      slug: lesson.slug,
      sources: { createMany: { data: lesson.sources } },
      spec: lesson.spec ?? undefined,
      specStatus: lesson.specStatus,
      summary: lesson.summary ?? undefined,
      title: lesson.title,
      visibility: "private",
    },
    select: { id: true },
  });

  await copySteps(tx, { lessonId: id, steps: lesson.steps });
  return id;
}

async function copyChapter(
  tx: TransactionClient,
  { chapter, courseId, into }: { chapter: SourceChapter; courseId: string; into: Into },
): Promise<{ id: string; lessonIds: [string, string][] }> {
  const { id } = await tx.chapter.create({
    data: {
      ...pickWriter(chapter),
      description: chapter.description,
      homeCourseId: courseId,
      identityKey: toKey(into, chapter.identityKey),
      language: into.language,
      level: chapter.level,
      normalizedTitle: chapter.normalizedTitle,
      objectives: chapter.objectives,
      organizationId: into.organizationId,
      outlineStatus: chapter.outlineStatus,
      slug: chapter.slug,
      title: chapter.title,
      visibility: "private",
    },
    select: { id: true },
  });

  const lessonIds: [string, string][] = [];

  for (const { lesson, position } of chapter.lessons) {
    // oxlint-disable-next-line no-await-in-loop -- A transaction has one connection.
    const lessonId = await copyLesson(tx, { chapterId: id, into, lesson });
    // oxlint-disable-next-line no-await-in-loop -- As above.
    await tx.chapterLesson.create({ data: { chapterId: id, lessonId, position } });
    lessonIds.push([lesson.identityKey, lessonId]);
  }

  return { id, lessonIds };
}

export type CopiedCourse = {
  courseId: string;
  language: SupportedLocale;
  /** The copies, by the key each lesson has in ours. */
  lessonIds: ReadonlyMap<string, string>;
};

/**
 * A course of ours as a company's own: its chapters, lessons, screens and pictures, word for word. From then on
 * the two have nothing to do with each other. Null when there's no such course.
 */
export async function copyCourse(
  tx: TransactionClient,
  { courseId, organizationId }: { courseId: string; organizationId: string },
): Promise<CopiedCourse | null> {
  const course = await tx.course.findUnique({ include: COURSE, where: { id: courseId } });

  if (!course || course.archivedAt || !isValidLocale(course.language)) {
    return null;
  }

  await lockCourseHome({ homeId: organizationId, transaction: tx });

  const { language, title } = course;
  const into = { language, organizationId };

  const { id } = await tx.course.create({
    data: {
      ...pickWriter(course),
      isPublished: false,
      language,
      normalizedTitle: course.normalizedTitle,
      organizationId,
      outlineStatus: course.outlineStatus,
      slug: await getAvailableCourseSlug(tx, { home: { organizationId }, language, title }),
      title,
      visibility: "private",
    },
    select: { id: true },
  });

  const lessonIds = new Map<string, string>();

  for (const { chapter, level, position } of course.courseChapters) {
    // oxlint-disable-next-line no-await-in-loop -- A transaction has one connection.
    const copy = await copyChapter(tx, { chapter, courseId: id, into });
    const chapterId = copy.id;
    // oxlint-disable-next-line no-await-in-loop -- As above.
    await tx.courseChapter.create({ data: { chapterId, courseId: id, level, position } });

    for (const [key, lessonId] of copy.lessonIds) {
      lessonIds.set(key, lessonId);
    }
  }

  return { courseId: id, language, lessonIds };
}
