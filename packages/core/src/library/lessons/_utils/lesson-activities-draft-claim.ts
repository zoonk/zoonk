import "server-only";
import { prisma } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { type LessonActivitiesDraft } from "../add-lesson-activities";

/** Outlasts a staff request (300 s), so a claim from a request that died frees itself. */
const DRAFT_CLAIM_MS = 360_000;

/** Only `claimLessonActivitiesDraft` writes `draft`, always a whole draft. */
function isSavedDraft(stored: unknown): stored is LessonActivitiesDraft {
  return typeof stored === "object" && stored !== null && "status" in stored;
}

function replay(stored: unknown): LessonActivitiesDraft | null {
  return isSavedDraft(stored) ? stored : null;
}

/**
 * Drafting costs model calls, so each lesson's plan and screens are drafted once: the request that
 * claims them drafts and saves the result, and any other request replays it, or hears that it's
 * still running. A failed draft frees its claim, so retrying drafts again.
 */
export async function claimLessonActivitiesDraft({
  base,
  draft,
  lessonId,
}: {
  base: string;
  draft: () => Promise<LessonActivitiesDraft>;
  lessonId: string;
}): Promise<LessonActivitiesDraft> {
  const source = { base, lessonId };
  const current = await prisma.lessonActivityDraft.findUnique({ where: { source } });
  const saved = replay(current?.draft);

  if (saved) {
    return saved;
  }

  const now = new Date();
  const claimExpiresAt = new Date(now.getTime() + DRAFT_CLAIM_MS);

  const claim = current
    ? await prisma.lessonActivityDraft.updateMany({
        data: { claimExpiresAt },
        where: { ...source, claimExpiresAt: { lte: now } },
      })
    : await prisma.lessonActivityDraft.createMany({
        data: { ...source, claimExpiresAt },
        skipDuplicates: true,
      });

  if (claim.count === 0) {
    const raced = await prisma.lessonActivityDraft.findUnique({ where: { source } });

    return (
      replay(raced?.draft) ?? {
        lessonId,
        reason: "Another request is drafting this lesson. Retry in a few minutes.",
        status: "running",
      }
    );
  }

  const owned = { ...source, claimExpiresAt };
  const { data, error } = await safeAsync(draft);

  if (error) {
    await prisma.lessonActivityDraft.deleteMany({ where: owned });
    throw error;
  }

  await prisma.lessonActivityDraft.updateMany({ data: { draft: data }, where: owned });

  return data;
}
