import "server-only";
import { type TransactionClient, db, eq, matching, tables } from "@zoonk/db";
import { type LibraryProvenance, toProvenanceData } from "../_utils/library-rows";
import { scheduleFreshnessChecks } from "../exams/freshness-checks";
import { CURRENT_STEPS } from "../lessons/lesson-versions";
import { createSourceChangeNotice } from "./content-review-flags";

export type SourceEditionNotice = {
  language: string;
  message: string;
  provenance: LibraryProvenance;
};

async function readCurrentEdition(tx: TransactionClient, sourceId: string): Promise<string> {
  const source = await tx.query.sources.findFirst({
    columns: { replacedById: true },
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

  return db.transaction(async (tx) => {
    const next = await tx.query.sources.findFirst({
      columns: { contentHash: true, replacedById: true },
      where: { id: sourceId },
    });

    const claimed =
      next && !next.replacedById
        ? await tx
            .update(tables.sources)
            .set({ nextCheckAt: null, replacedById: sourceId })
            .where(matching.sources({ id: previousSourceId, replacedById: { isNull: true } }))
            .returning({ contentHash: tables.sources.contentHash })
        : [];

    const [previous] = claimed;

    if (!next || !previous) {
      return { noticeId: null, sourceId: await readCurrentEdition(tx, previousSourceId) };
    }

    // Editions the old one replaced point at the newest, so every replaced edition is one step from it.
    await tx
      .update(tables.sources)
      .set({ replacedById: sourceId })
      .where(eq(tables.sources.replacedById, previousSourceId));

    await tx
      .update(tables.sourceLookups)
      .set({ checkedAt: new Date(), sourceId })
      .where(eq(tables.sourceLookups.sourceId, previousSourceId));

    // A law's articles keep their numbers and a guideline's pages are picked when read.
    await tx
      .delete(tables.lessonSources)
      .where(
        matching.lessonSources({ lesson: { sources: { sourceId } }, sourceId: previousSourceId }),
      );

    await tx
      .update(tables.lessonSources)
      .set({ sourceId })
      .where(eq(tables.lessonSources.sourceId, previousSourceId));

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

    const flagged = await tx.query.contentReviewFlags.findMany({
      columns: { lessonId: true },
      where: { lessonId: { isNotNull: true }, noticeId: created.id },
    });

    const lessonIds = flagged.flatMap((flag) => flag.lessonId ?? []);

    if (lessonIds.length > 0) {
      await tx
        .delete(tables.tutorSharedAnswers)
        .where(
          matching.tutorSharedAnswers({
            step: { lessonId: { in: [...lessonIds] }, ...CURRENT_STEPS },
          }),
        );
    }

    await scheduleFreshnessChecks({ db: tx, targets: [{ kind: "source", sourceId }] });

    return { noticeId: created.id, sourceId };
  });
}
