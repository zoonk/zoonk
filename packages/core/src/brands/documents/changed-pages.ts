import "server-only";
import { prisma } from "@zoonk/db";
import { collectJsonStrings } from "@zoonk/utils/json";
import { readLessonMapSentences } from "../../library/lessons/lesson-map";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { listPaidDocuments } from "./_utils/paid-documents";

const MAX_FAILURES = 3;
/** Enough of a lesson to see which names, numbers and steps it teaches. */
const MAX_LESSON_TEXT = 4000;

const OWES_CHECK = {
  noticeFailures: { lt: MAX_FAILURES },
  unnoticedChangedAt: { not: null },
} as const;

/**
 * Internal bridge for the daily sweep: documents whose changed pages were saved but never checked,
 * because the check failed or its run ended first. One being read checks its own.
 */
export function listDocumentsOwingChecks(): Promise<string[]> {
  return listPaidDocuments({
    orderBy: [{ id: "asc" }],
    where: { sources: { some: { source: OWES_CHECK } }, state: { in: ["failed", "ready"] } },
  });
}

/** Internal workflow bridge: the document's pages that changed since their lessons were checked. */
export async function listChangedPages(documentId: string): Promise<string[]> {
  const sources = await prisma.source.findMany({
    orderBy: { unnoticedChangedAt: "asc" },
    select: { id: true },
    where: { ...OWES_CHECK, brandDocuments: { some: { documentId } } },
  });

  return sources.map((source) => source.id);
}

/** The company's own written lessons that read an older text of the page. */
function readOlderText({
  contentHash,
  organizationId,
  sourceId,
}: Pick<ChangedPage, "contentHash" | "organizationId" | "sourceId">) {
  return {
    contentStatus: "completed" as const,
    homeChapter: { homeCourse: { archivedAt: null } },
    organizationId,
    setAsideAt: null,
    steps: {
      some: {
        ...CURRENT_STEPS,
        sources: { some: { contentHash: { not: contentHash }, sourceId } },
      },
    },
  };
}

export type ChangedPage = {
  change: string;
  contentHash: string;
  isPrivate: boolean;
  lessonIds: string[];
  organizationId: string;
  revision: number;
  sourceId: string;
  title: string;
};

/**
 * Internal workflow bridge: what changed on a page and which lessons were written from its older text.
 * Null when nobody has to look, which settles the change.
 */
export async function loadChangedPage(sourceId: string): Promise<ChangedPage | null> {
  const source = await prisma.source.findFirst({ where: { ...OWES_CHECK, id: sourceId } });

  if (!source?.organizationId || !source.unnoticedChanges) {
    return null;
  }

  const { contentHash, organizationId, unnoticedRevision } = source;

  const lessons = await prisma.lesson.findMany({
    orderBy: { id: "asc" },
    select: { id: true },
    where: readOlderText({ contentHash, organizationId, sourceId }),
  });

  if (lessons.length === 0) {
    await settleChangedPage({ keptLessonIds: [], revision: unnoticedRevision, sourceId });
    return null;
  }

  return {
    change: source.unnoticedChanges,
    contentHash,
    isPrivate: source.visibility === "private",
    lessonIds: lessons.map((lesson) => lesson.id),
    organizationId,
    revision: unnoticedRevision,
    sourceId,
    title: source.title,
  };
}

/** What these lessons teach. One archived or written again since they were listed is left out. */
export async function loadLessonsToCheck({
  lessonIds,
  page,
}: {
  lessonIds: readonly string[];
  page: Pick<ChangedPage, "contentHash" | "organizationId" | "sourceId">;
}) {
  const lessons = await prisma.lesson.findMany({
    orderBy: { id: "asc" },
    select: {
      canDo: true,
      id: true,
      steps: { orderBy: { position: "asc" }, select: { content: true }, where: CURRENT_STEPS },
      summary: true,
      title: true,
    },
    where: { ...readOlderText(page), id: { in: [...lessonIds] } },
  });

  return lessons.map((lesson) => ({
    canDo: lesson.canDo,
    id: lesson.id,
    ideas: readLessonMapSentences(lesson.summary),
    text: collectJsonStrings(lesson.steps.map((step) => step.content))
      .join(" ")
      .slice(0, MAX_LESSON_TEXT),
    title: lesson.title,
  }));
}

/**
 * Internal workflow bridge. Lessons the change leaves right now count as written from the current
 * text, so a later change is the next thing they're checked for. A page that changed again since
 * `revision` was read keeps owing its check.
 */
export async function settleChangedPage({
  keptLessonIds,
  revision,
  sourceId,
}: {
  keptLessonIds: readonly string[];
  revision: number;
  sourceId: string;
}): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.source.updateMany({
      data: {
        noticeFailures: 0,
        unnoticedChangedAt: null,
        unnoticedChanges: null,
        unnoticedFromHash: null,
        unnoticedRevision: { increment: 1 },
      },
      where: { id: sourceId, unnoticedRevision: revision },
    });

    if (count === 0 || keptLessonIds.length === 0) {
      return;
    }

    const { contentHash } = await tx.source.findUniqueOrThrow({
      select: { contentHash: true },
      where: { id: sourceId },
    });

    await tx.stepSource.updateMany({
      data: { contentHash },
      where: { sourceId, step: { lessonId: { in: [...keptLessonIds] } } },
    });
  });
}

/** Internal workflow bridge: a check that failed after its retries, tried again the next day. */
export async function recordFailedPageCheck({
  revision,
  sourceId,
}: {
  revision: number;
  sourceId: string;
}): Promise<void> {
  await prisma.source.updateMany({
    data: { noticeFailures: { increment: 1 } },
    where: { id: sourceId, unnoticedRevision: revision },
  });
}
