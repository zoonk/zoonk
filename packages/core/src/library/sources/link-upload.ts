import "server-only";
import { foundRow, matching, tables } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getAllowanceCacheTag } from "../../cache/tags";
import { releaseUploadInWrite } from "../../entitlements/upload-usage";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { type LearnerScope } from "../../learner/_utils/learner-scope";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { linkGoalSources } from "./link-goal-sources";
import { giveSources, givenTo } from "./own-sources";
import { type SourceStructure } from "./source-contract";

/** The learner's own copy that owed no reading becomes the file just sent, so its pictured pages are read from it. */
export type AdoptedUpload = {
  blobUrl: string | null;
  mimeType: string;
  structure: SourceStructure;
};

/** True when it owed the source's reading again. */
export async function linkUpload({
  goalId,
  learner: { organizationId, userId },
  sourceId,
  uploadId,
  usage,
  visualReading,
}: {
  goalId: string | null;
  learner: LearnerScope;
  sourceId: string;
  uploadId: string;
  usage?: { contentHash: string; recordId: string };
  visualReading?: { adopt?: AdoptedUpload };
}): Promise<boolean> {
  const result = await writeLearnerChange({ userId }, async (tx) => {
    const previous =
      usage &&
      (await tx.query.learnerSources.findFirst({
        where: {
          ...givenTo(organizationId),
          origin: "upload",
          source: { contentHash: usage.contentHash },
          userId,
        },
      }));

    const uploads = await tx
      .insert(tables.sourceUploads)
      .values({ id: uploadId, sourceId, userId })
      .onConflictDoNothing();

    const linked = await tx
      .insert(tables.learnerSources)
      .values({ origin: "upload", sourceId, userId })
      .onConflictDoNothing();

    const given = organizationId
      ? await giveSources(tx, { organizationId, sourceIds: [sourceId], userId })
      : 0;

    const { rowCount: uploaded } = linked.rowCount
      ? linked
      : await tx
          .update(tables.learnerSources)
          .set({ origin: "upload" })
          .where(matching.learnerSources({ origin: { ne: "upload" }, sourceId, userId }));

    const isFollowed = Boolean(uploaded) || given > 0;

    const attached = goalId
      ? await linkGoalSources(tx, { goalId, origin: "upload", sourceIds: [sourceId], userId })
      : 0;

    const reowed =
      uploads.rowCount && visualReading
        ? await tx
            .update(tables.sources)
            .set({ readState: "owed", ...visualReading.adopt })
            .where(
              matching.sources({
                id: sourceId,
                ownerId: userId,
                readState: visualReading.adopt ? { isNull: true } : { eq: "failed" },
              }),
            )
        : null;

    const adopted = Boolean(reowed?.rowCount);

    if (adopted) {
      await tx
        .update(tables.goalSources)
        .set({ answeredAt: null })
        .where(
          matching.goalSources({ answeredAt: { isNotNull: true }, goal: { userId }, sourceId }),
        );

      await oweFollowUps({
        db: tx,
        followUps: [{ input: { sourceId }, kind: "readUpload" }],
        userId,
      });
    }

    if (!usage && !uploads.rowCount && !isFollowed && attached === 0) {
      return unchanged({ adopted: false, released: false });
    }

    const released = !adopted && (Boolean(previous) || !isFollowed);

    if (usage) {
      if (released) {
        await releaseUploadInWrite({ recordId: usage.recordId, transaction: tx, userId });
      } else {
        foundRow(
          await tx
            .update(tables.usageRecords)
            .set({ countedAt: new Date() })
            .where(
              matching.usageRecords({
                id: usage.recordId,
                kind: "upload",
                releasedAt: { isNull: true },
                userId,
              }),
            )
            .returning({ id: tables.usageRecords.id }),
        );
      }
    }

    return { adopted, released };
  });

  if (usage && result.released) {
    revalidateCacheTags([getAllowanceCacheTag(userId)]);
  }

  return result.adopted;
}
