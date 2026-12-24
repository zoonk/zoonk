import "server-only";
import { pickCompanyPages } from "@zoonk/ai/tasks/brands/pick-company-pages";
import { prisma } from "@zoonk/db";
import { MAX_PICKED_PAGES } from "../../brands/problems/_utils/company-sources";
import {
  type ContentAnalytics,
  toContentAnalytics,
} from "../../library/generation/content-analytics";
import { systemDb } from "../access/system-db";
import { readBrief } from "../trainings/brief";
import { type PointCourse } from "../trainings/points/read-points";
import { readTrainingNeed } from "../trainings/training-need";

type Page = { id: string; kind: string; title: string; url: string | null };

/** The pages of the documents somebody picked, whole company's checked, each once. */
async function listPages({
  documentIds,
  organizationId,
}: {
  documentIds: readonly string[];
  organizationId: string;
}): Promise<Page[]> {
  const links = await prisma.brandDocumentSource.findMany({
    orderBy: [{ createdAt: "asc" }, { sourceId: "asc" }],
    select: { source: { select: { id: true, kind: true, title: true, url: true } } },
    where: {
      document: { archivedAt: null, id: { in: [...documentIds] }, organizationId },
      source: { extractedText: { not: null }, organizationId, replacedById: null },
    },
  });

  return [...new Map(links.map(({ source }) => [source.id, source])).values()];
}

/** A site has more pages than a course can teach, so only the ones about it are read, picked by their names. */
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

  const { title } = await prisma.course.findUniqueOrThrow({ where: { id: courseId } });
  const need = await readTrainingNeed(prisma, { id: courseId, organizationId, title });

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
 * Internal workflow bridge: what a course is written from, once the documents picked for it were read. Files are
 * read whole. Everything that writes, checks or answers in this course reads these and nothing else.
 */
export async function linkPickedDocuments(input: {
  analytics?: ContentAnalytics;
  course: PointCourse;
  workflowRunId: string;
}): Promise<void> {
  const { courseId, organizationId, trainingId } = input.course;

  const [training, chapter] = await Promise.all([
    systemDb(prisma, organizationId).teamsTraining.findFirst({ where: { id: trainingId } }),
    prisma.chapter.findFirst({ orderBy: { createdAt: "asc" }, where: { homeCourseId: courseId } }),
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

  await prisma.$transaction([
    prisma.chapterSource.deleteMany({
      where: { chapter: { homeCourseId: courseId }, sourceId: { notIn: sourceIds } },
    }),
    prisma.chapterSource.createMany({
      data: sourceIds.map((sourceId, position) => ({ chapterId: chapter.id, position, sourceId })),
      skipDuplicates: true,
    }),
  ]);
}
