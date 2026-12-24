import { and, found } from "@zoonk/db";
import "server-only";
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
      (await tx.orm.public.LearnerSource.where(givenTo(organizationId))
        .where((row) =>
          and(
            row.origin.eq("upload"),
            row.source.some((source) => source.contentHash.eq(usage.contentHash)),
            row.userId.eq(userId),
          ),
        )
        .first());

    const uploads = await tx.orm.public.SourceUpload.createAndCount(
      [{ id: uploadId, sourceId, userId }],
      { onConflict: "skip" },
    );

    const linked = await tx.orm.public.LearnerSource.createAndCount(
      [{ origin: "upload", sourceId, userId }],
      { onConflict: "skip" },
    );

    const given = organizationId
      ? await giveSources(tx, { organizationId, sourceIds: [sourceId], userId })
      : 0;

    const uploaded =
      linked > 0
        ? linked
        : await tx.orm.public.LearnerSource.where({ sourceId, userId })
            .where((link) => link.origin.neq("upload"))
            .updateAndCount({ origin: "upload" });

    const attached = goalId
      ? await linkGoalSources(tx, { goalId, origin: "upload", sourceIds: [sourceId], userId })
      : 0;

    const reowed =
      uploads > 0 && visualReading
        ? await tx.orm.public.Source.where({
            id: sourceId,
            ownerId: userId,
            readState: visualReading.adopt ? null : "failed",
          }).updateAndCount({ readState: "owed", ...visualReading.adopt })
        : 0;

    if (reowed > 0) {
      await tx.orm.public.GoalSource.where((row) =>
        and(
          row.answeredAt.isNotNull(),
          row.goal.some((goal) => goal.userId.eq(userId)),
          row.sourceId.eq(sourceId),
        ),
      ).updateAndCount({ answeredAt: null });

      await oweFollowUps({
        db: tx,
        followUps: [{ input: { sourceId }, kind: "readUpload" }],
        userId,
      });
    }

    if (!usage && uploads + uploaded + given + attached === 0) {
      return unchanged({ adopted: false, released: false });
    }

    const released = reowed === 0 && (Boolean(previous) || uploaded + given === 0);

    if (usage) {
      if (released) {
        await releaseUploadInWrite({ recordId: usage.recordId, transaction: tx, userId });
      } else {
        await found(
          tx.orm.public.UsageRecord.where({
            id: usage.recordId,
            kind: "upload",
            releasedAt: null,
            userId,
          }).updateAll({ countedAt: new Date() }),
        );
      }
    }

    return { adopted: reowed > 0, released };
  });

  if (usage && result.released) {
    revalidateCacheTags([getAllowanceCacheTag(userId)]);
  }

  return result.adopted;
}
