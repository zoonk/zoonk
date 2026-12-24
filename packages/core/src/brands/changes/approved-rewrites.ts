import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { getLibraryLessonCacheTag } from "../../cache/tags";
import { type StoredChange, contentFixChangesSchema } from "../../content-fixes/contract";
import { markReadingPlansChanged } from "../../learner/_utils/mark-learner-changed";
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
  const written = await prisma.lesson.findMany({
    orderBy: { id: "asc" },
    select: { id: true },
    where: { contentStatus: "completed", homeChapter: { homeCourseId: id } },
  });

  return { ...comparison, keptLessonIds: written.map((lesson) => lesson.id) };
}

/** Internal workflow bridge: what an approved batch asks to write, as the approver read it. */
export async function loadApprovedRewrites(batchId: string): Promise<ApprovedRewrites | null> {
  const fixes = await prisma.contentFix.findMany({
    orderBy: { id: "asc" },
    where: { batchId, organizationId: { not: null }, status: "applied" },
  });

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
  const steps = await tx.step.findMany({
    select: { item: { select: { id: true, retiredAt: true } }, version: true },
    where: { lessonId, ...CURRENT_STEPS },
  });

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
  const fix = await tx.contentFix.findUniqueOrThrow({ where: { id: fixId } });
  const since = { gt: fix.decidedAt ?? fix.createdAt };

  const [written, edited] = [
    await tx.step.count({ where: { createdAt: since, lessonId, ...CURRENT_STEPS } }),
    await tx.contentFix.count({
      where: {
        NOT: { changes: { array_contains: [{ op: "rewrite" }] } },
        decidedAt: since,
        status: "applied",
        unit: "lesson",
        unitId: lessonId,
      },
    }),
  ];

  return written + edited > 0;
}

type Opening = {
  lessonId: string;
  /** Names who asked, so a retry gets the same answer. */
  run: string;
  /** What else has to be true, read under the same lock. */
  stopped?: (tx: TransactionClient) => Promise<boolean>;
};

/**
 * Opens a written lesson to be written again, planned anew from what it teaches now. Someone in
 * the middle of it keeps the version they started. Null when it's gone, was archived or is already
 * being written.
 */
export async function openWrittenLesson({
  lessonId,
  run,
  stopped,
}: Opening): Promise<EarlierLesson | null> {
  const earlier = await prisma.$transaction(async (tx) => {
    const lesson = await tx.lesson.findFirst({
      omit: { spec: true, summary: true },
      where: {
        OR: [{ contentStatus: "completed" }, { contentRunId: run, contentStatus: "failed" }],
        chapters: { some: { chapter: { courses: { some: { course: { archivedAt: null } } } } } },
        id: lessonId,
        setAsideAt: null,
      },
    });

    if (!lesson || (await stopped?.(tx))) {
      return null;
    }

    await markReadingPlansChanged(tx, { lessonIds: [lessonId] });

    const current = await readEarlier(tx, lessonId);

    if (!current) {
      return null;
    }

    const { count } = await tx.lesson.updateMany({
      data: { contentRunId: run, contentStatus: "failed", specStatus: "pending" },
      where: {
        contentRunId: lesson.contentRunId,
        contentStatus: lesson.contentStatus,
        id: lessonId,
      },
    });

    return count > 0 ? current : null;
  });

  if (earlier) {
    revalidateCourseContent([getLibraryLessonCacheTag(lessonId)]);
  }

  return earlier;
}

/** The same for an approved change, unless the lesson changed since the approval. */
export function openLessonRewrite({
  fixId,
  lessonId,
}: {
  fixId: string;
  lessonId: string;
}): Promise<EarlierLesson | null> {
  return openWrittenLesson({
    lessonId,
    run: toRewriteRun(fixId),
    stopped: (tx) => changedSinceApproval(tx, { fixId, lessonId }),
  });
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
  const restored = await prisma.$transaction(async (tx) => {
    await markReadingPlansChanged(tx, { lessonIds: [lessonId] });

    const rewritten = await tx.step.count({
      where: { lessonId, ...CURRENT_STEPS, version: { gt: version } },
    });

    const { count } =
      rewritten > 0
        ? { count: 0 }
        : await tx.lesson.updateMany({
            data: { contentStatus: "completed", heldBackDrafts: [], setAsideAt: null },
            where: { contentStatus: { not: "running" }, id: lessonId },
          });

    if (count === 0) {
      return false;
    }

    await tx.step.updateMany({
      data: { retiredAt: null },
      where: { lessonId, staged: false, version },
    });

    await tx.item.updateMany({ data: { retiredAt: null }, where: { id: { in: itemIds } } });
    return true;
  });

  if (restored) {
    revalidateCourseContent([getLibraryLessonCacheTag(lessonId)]);
  }

  return restored;
}
