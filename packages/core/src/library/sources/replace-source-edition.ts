import "server-only";
import { type TransactionClient, and, prisma } from "@zoonk/db";
import { type LibraryProvenance, toProvenanceData } from "../_utils/library-rows";
import { scheduleFreshnessChecks } from "../exams/freshness-checks";
import { isCurrentStep } from "../lessons/lesson-versions";
import { createSourceChangeNotice } from "./content-review-flags";

export type SourceEditionNotice = {
  language: string;
  message: string;
  provenance: LibraryProvenance;
};

async function readCurrentEdition(tx: TransactionClient, sourceId: string): Promise<string> {
  const source = await tx.orm.public.Source.where({ id: sourceId }).select("replacedById").first();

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

  return prisma.transaction(async (tx) => {
    const next = await tx.orm.public.Source.where({ id: sourceId })
      .select("contentHash", "replacedById")
      .first();

    const claimed =
      next && !next.replacedById
        ? await tx.orm.public.Source.where({ id: previousSourceId, replacedById: null })
            .select("contentHash")
            .updateAll({ nextCheckAt: null, replacedById: sourceId })
        : [];

    const [previous] = claimed;

    if (!next || !previous) {
      return { noticeId: null, sourceId: await readCurrentEdition(tx, previousSourceId) };
    }

    // Editions the old one replaced point at the newest, so every replaced edition is one step from it.
    await tx.orm.public.Source.where({ replacedById: previousSourceId }).updateAndCount({
      replacedById: sourceId,
    });

    await tx.orm.public.SourceLookup.where({ sourceId: previousSourceId }).updateAndCount({
      checkedAt: new Date(),
      sourceId,
    });

    // A law's articles keep their numbers and a guideline's pages are picked when read.
    await tx.orm.public.LessonSource.where((row) =>
      and(
        row.lesson.some((lesson) => lesson.sources.some((source) => source.sourceId.eq(sourceId))),
        row.sourceId.eq(previousSourceId),
      ),
    ).deleteAndCount();

    await tx.orm.public.LessonSource.where({ sourceId: previousSourceId }).updateAndCount({
      sourceId,
    });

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

    const flagged = await tx.orm.public.ContentReviewFlag.where((row) =>
      and(row.lessonId.isNotNull(), row.noticeId.eq(created.id)),
    )
      .select("lessonId")
      .all();

    const lessonIds = flagged.flatMap((flag) => flag.lessonId ?? []);

    if (lessonIds.length > 0) {
      await tx.orm.public.TutorSharedAnswer.where((answer) =>
        answer.step.some((step, tools) =>
          and(isCurrentStep(step, tools), step.lessonId.in(lessonIds)),
        ),
      ).deleteAndCount();
    }

    await scheduleFreshnessChecks({ db: tx, targets: [{ kind: "source", sourceId }] });

    return { noticeId: created.id, sourceId };
  });
}
