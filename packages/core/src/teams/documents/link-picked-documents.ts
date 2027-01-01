import "server-only";
import { pickCompanyPages } from "@zoonk/ai/tasks/brands/pick-company-pages";
import { asc, db, foundRow, matching, tables } from "@zoonk/db";
import { MAX_PICKED_PAGES } from "../../brands/written-courses/_utils/company-sources";
import {
  type ContentAnalytics,
  toContentAnalytics,
} from "../../library/generation/content-analytics";
import { systemDb } from "../access/system-db";
import { readBrief } from "../trainings/brief";
import { type PointCourse } from "../trainings/points/read-points";
import { readTrainingNeed } from "../trainings/training-need";

type Page = { id: string; kind: string; title: string; url: string | null };

async function listPages({
  documentIds,
  organizationId,
}: {
  documentIds: readonly string[];
  organizationId: string;
}): Promise<Page[]> {
  const links = await db.query.brandDocumentSources.findMany({
    columns: {},
    orderBy: (row) => [asc(row.createdAt), asc(row.sourceId)],
    where: {
      document: { archivedAt: { isNull: true }, id: { in: [...documentIds] }, organizationId },
      source: {
        extractedText: { isNotNull: true },
        organizationId,
        replacedById: { isNull: true },
      },
    },
    with: { source: { columns: { id: true, kind: true, title: true, url: true } } },
  });

  return [...new Map(links.map(({ source }) => [source.id, source])).values()];
}

async function pickWebPages({
  analytics,
  course: { courseId, organizationId },
  pages,
  workflowRunId,
}: {
  analytics?: ContentAnalytics;
  course: PointCourse;
  pages: readonly Page[];
  workflowRunId: string;
}): Promise<Page[]> {
  if (pages.length <= MAX_PICKED_PAGES) {
    return [...pages];
  }

  const { title } = foundRow(await db.query.courses.findFirst({ where: { id: courseId } }));
  const need = await readTrainingNeed(db, { id: courseId, organizationId, title });

  const { data } = await pickCompanyPages({
    analytics: toContentAnalytics({
      analytics,
      scope: { ownerId: null, teamId: organizationId },
      workflowRunId,
    }),
    limit: MAX_PICKED_PAGES,
    need: `${need.title}\n${need.summary}`,
    pages: pages.map((page) => ({ address: page.url, title: page.title })),
  });

  return data.pages.flatMap((number) => pages[number - 1] ?? []);
}

/**
 * Internal workflow bridge: files are read whole. Everything that writes, checks or answers in this course
 * reads these pages and nothing else.
 */
export async function linkPickedDocuments(input: {
  analytics?: ContentAnalytics;
  course: PointCourse;
  workflowRunId: string;
}): Promise<void> {
  const { courseId, organizationId, trainingId } = input.course;

  const [training, chapter] = await Promise.all([
    systemDb(db, organizationId).query.teamsTrainings.findFirst({ where: { id: trainingId } }),
    db.query.chapters.findFirst({
      orderBy: (row) => [asc(row.createdAt), asc(row.id)],
      where: { homeCourseId: courseId },
    }),
  ]);

  const { documentIds } = readBrief(training?.brief);

  if (!chapter) {
    return;
  }

  const pages = await listPages({ documentIds, organizationId });
  const files = pages.filter(({ kind }) => kind === "upload");

  const web = await pickWebPages({
    ...input,
    pages: pages.filter(({ kind }) => kind !== "upload"),
  });

  const sourceIds = [...files, ...web].map(({ id }) => id);

  await db.transaction(async (tx) => {
    await tx
      .delete(tables.chapterSources)
      .where(
        matching.chapterSources({
          chapter: { homeCourseId: courseId },
          sourceId: { notIn: sourceIds },
        }),
      );

    if (sourceIds.length > 0) {
      await tx
        .insert(tables.chapterSources)
        .values(
          sourceIds.map((sourceId, position) => ({ chapterId: chapter.id, position, sourceId })),
        )
        .onConflictDoNothing();
    }
  });
}
