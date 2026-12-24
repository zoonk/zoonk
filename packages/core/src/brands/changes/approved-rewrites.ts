import "server-only";
import { type TransactionClient, and, countRows, jsonAt, not, or, prisma } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getLibraryLessonCacheTag } from "../../cache/tags";
import { type StoredChange, contentFixChangesSchema } from "../../content-fixes/contract";
import { markReadingPlansChanged } from "../../learner/_utils/mark-learner-changed";
import { LESSON_COLUMNS } from "../../library/lessons/lesson-columns";
import { CURRENT_STEPS } from "../../library/lessons/lesson-versions";
import { type ReleaseComparisonResult } from "../../library/products/release-comparison";

type ReleaseMove = Extract<StoredChange, { op: "moveToRelease" }>;

export type ApprovedRewrites = {
  lessons: { fixId: string; lessonId: string }[];
  release: {
    comparison: ReleaseComparisonResult;
    courseId: string;
    fromReleaseId: string | null;
    toReleaseId: string;
  } | null;
};

/**
 * The course's written lessons stay as they are when it moves: an approved one is written again
 * once the company's bill has room, and one the company edited since, or added, is its own.
 */
async function keepWrittenLessons({
  comparison,
  id,
}: ReleaseMove): Promise<ReleaseComparisonResult> {
  const written = await prisma.orm.public.Lesson.where((row) =>
    and(
      row.contentStatus.eq("completed"),
      row.homeChapter.some((homeChapter) => homeChapter.homeCourseId.eq(id)),
    ),
  )
    .orderBy((row) => row.id.asc())
    .select("id")
    .all();

  return { ...comparison, keptLessonIds: written.map((lesson) => lesson.id) };
}

/** Internal workflow bridge: what an approved batch asks to write, as the approver read it. */
export async function loadApprovedRewrites(batchId: string): Promise<ApprovedRewrites | null> {
  const fixes = await prisma.orm.public.ContentFix.where((row) =>
    and(row.batchId.eq(batchId), row.organizationId.isNotNull(), row.status.eq("applied")),
  )
    .orderBy((row) => row.id.asc())
    .all();

  if (fixes.length === 0) {
    return null;
  }

  const changes = fixes.flatMap((fix) =>
    contentFixChangesSchema.parse(fix.changes).map((change) => ({ change, fixId: fix.id })),
  );

  const move = changes
    .map(({ change }) => change)
    .find((change): change is ReleaseMove => change.op === "moveToRelease");

  return {
    lessons: changes.flatMap(({ change, fixId }) =>
      change.op === "rewrite" ? [{ fixId, lessonId: change.id }] : [],
    ),
    release: move
      ? {
          comparison: await keepWrittenLessons(move),
          courseId: move.id,
          fromReleaseId: move.fromReleaseId,
          toReleaseId: move.toReleaseId,
        }
      : null,
  };
}

/** The screens and practice questions people have now, to put back if nothing new is written. */
export type EarlierLesson = { itemIds: string[]; version: number };

function toRewriteRun(fixId: string): string {
  return `rewrite:${fixId}`;
}

async function readEarlier(tx: TransactionClient, lessonId: string): Promise<EarlierLesson | null> {
  const steps = await tx.orm.public.Step.where({ lessonId, ...CURRENT_STEPS })
    .select("version")
    .include("item", (item) => item.select("id", "retiredAt"))
    .all();

  const [first] = steps;

  return first
    ? {
        itemIds: steps.flatMap(({ item }) => (item && !item.retiredAt ? [item.id] : [])),
        version: first.version,
      }
    : null;
}

/** Written again since, or changed by the company while it waited: either way what's there is theirs. */
async function changedSinceApproval(
  tx: TransactionClient,
  { fixId, lessonId }: { fixId: string; lessonId: string },
): Promise<boolean> {
  const fix = await tx.orm.public.ContentFix.where({ id: fixId }).firstOrThrow();
  const since = fix.decidedAt ?? fix.createdAt;

  const [written, edited] = [
    await countRows(
      tx.orm.public.Step.where({ lessonId, ...CURRENT_STEPS }).where((step) =>
        step.createdAt.gt(since),
      ),
    ),
    await countRows(
      tx.orm.public.ContentFix.where((row, tools) =>
        and(
          not(jsonAt(tools, row.changes).contains([{ op: "rewrite" }])),
          row.decidedAt.gt(since),
          row.status.eq("applied"),
          row.unit.eq("lesson"),
          row.unitId.eq(lessonId),
        ),
      ),
    ),
  ];

  return written + edited > 0;
}

/**
 * Opens an approved lesson to be written again, planned anew from what it teaches now. Someone in
 * the middle of it keeps the version they started. Null when it's gone, was archived, changed
 * since the approval or is already being written. A retry of the same approval gets the same answer.
 */
export async function openLessonRewrite({
  fixId,
  lessonId,
}: {
  fixId: string;
  lessonId: string;
}): Promise<EarlierLesson | null> {
  const run = toRewriteRun(fixId);

  const earlier = await prisma.transaction(async (tx) => {
    const lesson = await tx.orm.public.Lesson.where({ id: lessonId, setAsideAt: null })
      .where((row) =>
        and(
          or(
            row.contentStatus.eq("completed"),
            and(row.contentRunId.eq(run), row.contentStatus.eq("failed")),
          ),
          row.chapters.some((place) =>
            place.chapter.some((chapter) =>
              chapter.courses.some((shelf) => shelf.course.some({ archivedAt: null })),
            ),
          ),
        ),
      )
      .select(...LESSON_COLUMNS)
      .first();

    if (!lesson || (await changedSinceApproval(tx, { fixId, lessonId }))) {
      return null;
    }

    await markReadingPlansChanged(tx, { lessonIds: [lessonId] });

    const current = await readEarlier(tx, lessonId);

    if (!current) {
      return null;
    }

    const count = await tx.orm.public.Lesson.where({
      contentRunId: lesson.contentRunId,
      contentStatus: lesson.contentStatus,
      id: lessonId,
    }).updateAndCount({ contentRunId: run, contentStatus: "failed", specStatus: "pending" });

    return count > 0 ? current : null;
  });

  if (earlier) {
    revalidateCourseContent([getLibraryLessonCacheTag(lessonId)]);
  }

  return earlier;
}

/**
 * Puts the earlier screens back when writing them again came to nothing, so a company never loses a
 * lesson by approving a better one. A lesson with new screens is left alone.
 */
export async function restoreEarlierLesson({
  earlier: { itemIds, version },
  lessonId,
}: {
  earlier: EarlierLesson;
  lessonId: string;
}): Promise<boolean> {
  const restored = await prisma.transaction(async (tx) => {
    await markReadingPlansChanged(tx, { lessonIds: [lessonId] });

    const rewritten = await countRows(
      tx.orm.public.Step.where({ lessonId, ...CURRENT_STEPS }).where((step) =>
        step.version.gt(version),
      ),
    );

    const count =
      rewritten > 0
        ? 0
        : await tx.orm.public.Lesson.where({ id: lessonId })
            .where((lesson) => lesson.contentStatus.neq("running"))
            .updateAndCount({ contentStatus: "completed", heldBackDrafts: [], setAsideAt: null });

    if (count === 0) {
      return false;
    }

    await tx.orm.public.Step.where({ lessonId, staged: false, version }).updateAndCount({
      retiredAt: null,
    });

    await tx.orm.public.Item.where((row) => row.id.in(itemIds)).updateAndCount({ retiredAt: null });
    return true;
  });

  if (restored) {
    revalidateCourseContent([getLibraryLessonCacheTag(lessonId)]);
  }

  return restored;
}
