import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { type LibraryProvenance, toProvenanceData } from "../_utils/library-rows";
import { scheduleFreshnessChecks } from "../exams/freshness-checks";
import { CURRENT_STEPS } from "../lessons/lesson-versions";
import { createSourceChangeNotice, lockSourcesForNotice } from "./content-review-flags";

export type SourceEditionNotice = {
  language: string;
  message: string;
  provenance: LibraryProvenance;
};

async function readCurrentEdition(tx: TransactionClient, sourceId: string): Promise<string> {
  const source = await tx.source.findUnique({
    select: { replacedById: true },
    where: { id: sourceId },
  });

  return source?.replacedById ?? sourceId;
}

/**
 * Internal workflow bridge: `sourceId` must be a newer edition of the same document that a lookup's
 * judge accepted. Returns the edition that now stands for the old one, another run's when that run
 * replaced it first (`noticeId` is null then), so every lookup records the same one.
 */
export async function replaceSourceEdition({
  notice,
  previousSourceId,
  sourceId,
}: {
  notice: SourceEditionNotice;
  previousSourceId: string;
  sourceId: string;
}): Promise<{ noticeId: string | null; sourceId: string }> {
  if (previousSourceId === sourceId) {
    return { noticeId: null, sourceId };
  }

  return prisma.$transaction(async (tx) => {
    // Both editions in id order before either is changed, the order a lesson linking both takes.
    await lockSourcesForNotice(tx, [previousSourceId, sourceId]);

    const next = await tx.source.findUnique({
      select: { contentHash: true, replacedById: true },
      where: { id: sourceId },
    });

    const claimed =
      next && !next.replacedById
        ? await tx.source.updateManyAndReturn({
            data: { nextCheckAt: null, replacedById: sourceId },
            select: { contentHash: true },
            where: { id: previousSourceId, replacedById: null },
          })
        : [];

    const [previous] = claimed;

    if (!next || !previous) {
      return { noticeId: null, sourceId: await readCurrentEdition(tx, previousSourceId) };
    }

    // Editions the old one replaced point at the newest, so every replaced edition is one step from it.
    await tx.source.updateMany({
      data: { replacedById: sourceId },
      where: { replacedById: previousSourceId },
    });

    await tx.sourceLookup.updateMany({
      data: { checkedAt: new Date(), sourceId },
      where: { sourceId: previousSourceId },
    });

    // A law's articles keep their numbers and a guideline's pages are picked when read.
    await tx.lessonSource.deleteMany({
      where: { lesson: { sources: { some: { sourceId } } }, sourceId: previousSourceId },
    });

    await tx.lessonSource.updateMany({ data: { sourceId }, where: { sourceId: previousSourceId } });

    const created = await createSourceChangeNotice({
      data: {
        contentHash: next.contentHash,
        examBlueprintId: null,
        fields: ["edition"],
        language: notice.language,
        message: notice.message,
        previousHash: previous.contentHash,
        sourceId,
        ...toProvenanceData(notice.provenance),
      },
      replacedSourceId: previousSourceId,
      tx,
    });

    const flagged = await tx.contentReviewFlag.findMany({
      select: { lessonId: true },
      where: { lessonId: { not: null }, noticeId: created.id },
    });

    const lessonIds = flagged.flatMap((flag) => flag.lessonId ?? []);

    if (lessonIds.length > 0) {
      await tx.tutorSharedAnswer.deleteMany({
        where: { step: { lessonId: { in: lessonIds }, ...CURRENT_STEPS } },
      });
    }

    await scheduleFreshnessChecks({ db: tx, targets: [{ kind: "source", sourceId }] });

    return { noticeId: created.id, sourceId };
  });
}
