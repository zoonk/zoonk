import "server-only";
import { type Filter, and, prisma } from "@zoonk/db";
import { collectJsonStrings } from "@zoonk/utils/json";
import { readLessonMapSentences } from "../../library/lessons/lesson-map";
import { CURRENT_STEPS, isCurrentStep } from "../../library/lessons/lesson-versions";
import { listPaidDocuments } from "./_utils/paid-documents";

const MAX_FAILURES = 3;
/** Enough of a lesson to see which names, numbers and steps it teaches. */
const MAX_LESSON_TEXT = 4000;

const owesCheck: Filter<"Source"> = (source) =>
  and(source.noticeFailures.lt(MAX_FAILURES), source.unnoticedChangedAt.isNotNull());

/**
 * Internal bridge for the daily sweep: documents whose changed pages were saved but never checked,
 * because the check failed or its run ended first. One being read checks its own.
 */
export function listDocumentsOwingChecks(): Promise<string[]> {
  return listPaidDocuments({
    where: (document) =>
      and(
        document.sources.some((page) => page.source.some(owesCheck)),
        document.state.in(["failed", "ready"]),
      ),
  });
}

/** Internal workflow bridge: the document's pages that changed since their lessons were checked. */
export async function listChangedPages(documentId: string): Promise<string[]> {
  const sources = await prisma.orm.public.Source.where((row, tools) =>
    and(
      owesCheck(row, tools),
      row.brandDocuments.some((brandDocument) => brandDocument.documentId.eq(documentId)),
    ),
  )
    .orderBy((row) => row.unnoticedChangedAt.asc())
    .select("id")
    .all();

  return sources.map((source) => source.id);
}

/** The company's own written lessons that read an older text of the page. */
function readOlderText({
  contentHash,
  organizationId,
  sourceId,
}: Pick<ChangedPage, "contentHash" | "organizationId" | "sourceId">): Filter<"Lesson"> {
  return (lesson) =>
    and(
      lesson.contentStatus.eq("completed"),
      lesson.homeChapter.some((chapter) => chapter.homeCourse.some({ archivedAt: null })),
      lesson.organizationId.eq(organizationId),
      lesson.setAsideAt.isNull(),
      lesson.steps.some((step, tools) =>
        and(
          isCurrentStep(step, tools),
          step.sources.some((cited) =>
            and(cited.contentHash.neq(contentHash), cited.sourceId.eq(sourceId)),
          ),
        ),
      ),
    );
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
  const source = await prisma.orm.public.Source.where({ id: sourceId }).where(owesCheck).first();

  if (!source?.organizationId || !source.unnoticedChanges) {
    return null;
  }

  const { contentHash, organizationId, unnoticedRevision } = source;

  const lessons = await prisma.orm.public.Lesson.where(
    readOlderText({ contentHash, organizationId, sourceId }),
  )
    .orderBy((row) => row.id.asc())
    .select("id")
    .all();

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
  const lessons = await prisma.orm.public.Lesson.where(readOlderText(page))
    .where((row) => row.id.in([...lessonIds]))
    .orderBy((row) => row.id.asc())
    .select("canDo", "id", "summary", "title")
    .include("steps", (steps) =>
      steps
        .where(CURRENT_STEPS)
        .orderBy((step) => step.position.asc())
        .select("content"),
    )
    .all();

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
  await prisma.transaction(async (tx) => {
    const count = await tx.orm.public.Source.where({
      id: sourceId,
      unnoticedRevision: revision,
    }).updateAndCount((current, { fns }) => ({
      noticeFailures: 0,
      unnoticedChangedAt: null,
      unnoticedChanges: null,
      unnoticedFromHash: null,
      unnoticedRevision: fns.add(current.unnoticedRevision, 1),
    }));

    if (count === 0 || keptLessonIds.length === 0) {
      return;
    }

    const { contentHash } = await tx.orm.public.Source.where({ id: sourceId })
      .select("contentHash")
      .firstOrThrow();

    await tx.orm.public.StepSource.where((row) =>
      and(
        row.sourceId.eq(sourceId),
        row.step.some((step) => step.lessonId.in([...keptLessonIds])),
      ),
    ).updateAndCount({ contentHash });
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
  await prisma.orm.public.Source.where({
    id: sourceId,
    unnoticedRevision: revision,
  }).updateAndCount((current, { fns }) => ({ noticeFailures: fns.add(current.noticeFailures, 1) }));
}
