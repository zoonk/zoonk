import "server-only";
import { type Filter, db, foundRow, matching, sql, tables } from "@zoonk/db";
import { collectJsonStrings } from "@zoonk/utils/json";
import { readLessonMapSentences } from "../../library/lessons/lesson-map";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { noteGoneLines } from "../draft-asks/note-gone-lines";
import { listPaidDocuments } from "./_utils/paid-documents";

const MAX_FAILURES = 3;
/** Enough of a lesson to see which names, numbers and steps it teaches. */
const MAX_LESSON_TEXT = 4000;

const OWES_CHECK = {
  noticeFailures: { lt: MAX_FAILURES },
  unnoticedChangedAt: { isNotNull: true },
} satisfies Filter<"sources">;

/**
 * Internal bridge for the daily sweep: documents whose changed pages were saved but never checked,
 * because the check failed or its run ended first. One being read checks its own.
 */
export function listDocumentsOwingChecks(): Promise<string[]> {
  return listPaidDocuments({
    orderBy: { id: "asc" },
    where: { sources: { source: OWES_CHECK }, state: { in: ["failed", "ready"] } },
  });
}

/** Internal workflow bridge: the document's pages that changed since their lessons were checked. */
export async function listChangedPages(documentId: string): Promise<string[]> {
  const sources = await db.query.sources.findMany({
    columns: { id: true },
    orderBy: { unnoticedChangedAt: "asc" },
    where: { ...OWES_CHECK, brandDocuments: { documentId } },
  });

  return sources.map((source) => source.id);
}

/**
 * The company's own written lessons that read an older text of the page. One on its public page shows
 * the product as someone pictured it, so only a person changes it.
 */
function readOlderText({
  contentHash,
  organizationId,
  sourceId,
}: Pick<ChangedPage, "contentHash" | "organizationId" | "sourceId">) {
  return {
    contentStatus: "completed",
    homeChapter: { homeCourse: { academyCourse: false, archivedAt: { isNull: true } } },
    organizationId,
    setAsideAt: { isNull: true },
    steps: { ...CURRENT_STEPS, sources: { contentHash: { ne: contentHash }, sourceId } },
  } satisfies Filter<"lessons">;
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
 * Null when nobody has to look, which settles the change. A lesson on the company's page is only
 * noted, by code, for its team to read.
 */
export async function loadChangedPage(sourceId: string): Promise<ChangedPage | null> {
  const source = await db.query.sources.findFirst({ where: { ...OWES_CHECK, id: sourceId } });

  if (!source?.organizationId || !source.unnoticedChanges) {
    return null;
  }

  const { contentHash, organizationId, unnoticedRevision } = source;
  await noteGoneLines({ change: source.unnoticedChanges, organizationId, sourceId });

  const lessons = await db.query.lessons.findMany({
    columns: { id: true },
    orderBy: { id: "asc" },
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
  const lessons = await db.query.lessons.findMany({
    columns: { canDo: true, id: true, summary: true, title: true },
    orderBy: { id: "asc" },
    where: { ...readOlderText(page), id: { in: [...lessonIds] } },
    with: {
      steps: { columns: { content: true }, orderBy: { position: "asc" }, where: CURRENT_STEPS },
    },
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
  await db.transaction(async (tx) => {
    const count =
      (
        await tx
          .update(tables.sources)
          .set({
            noticeFailures: 0,
            unnoticedChangedAt: null,
            unnoticedChanges: null,
            unnoticedFromHash: null,
            unnoticedRevision: sql`${tables.sources.unnoticedRevision} + ${1}`,
          })
          .where(matching.sources({ id: sourceId, unnoticedRevision: revision }))
      ).rowCount ?? 0;

    if (count === 0 || keptLessonIds.length === 0) {
      return;
    }

    const { contentHash } = foundRow(
      await tx.query.sources.findFirst({ columns: { contentHash: true }, where: { id: sourceId } }),
    );

    await tx
      .update(tables.stepSources)
      .set({ contentHash })
      .where(matching.stepSources({ sourceId, step: { lessonId: { in: [...keptLessonIds] } } }));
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
  await db
    .update(tables.sources)
    .set({ noticeFailures: sql`${tables.sources.noticeFailures} + ${1}` })
    .where(matching.sources({ id: sourceId, unnoticedRevision: revision }));
}
