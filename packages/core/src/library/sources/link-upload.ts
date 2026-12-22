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
      (await tx.learnerSource.findFirst({
        where: {
          ...givenTo(organizationId),
          origin: "upload",
          source: { contentHash: usage.contentHash },
          userId,
        },
      }));

    const uploads = await tx.sourceUpload.createMany({
      data: { id: uploadId, sourceId, userId },
      skipDuplicates: true,
    });

    const linked = await tx.learnerSource.createMany({
      data: { origin: "upload", sourceId, userId },
      skipDuplicates: true,
    });

    const given = organizationId
      ? await giveSources(tx, { organizationId, sourceIds: [sourceId], userId })
      : 0;

    const uploaded =
      linked.count > 0
        ? linked
        : await tx.learnerSource.updateMany({
            data: { origin: "upload" },
            where: { origin: { not: "upload" }, sourceId, userId },
          });

    const attached = goalId
      ? await linkGoalSources(tx, { goalId, origin: "upload", sourceIds: [sourceId], userId })
      : 0;

    const reowed =
      uploads.count > 0 && visualReading
        ? await tx.source.updateMany({
            data: { readState: "owed", ...visualReading.adopt },
            where: {
              id: sourceId,
              ownerId: userId,
              readState: visualReading.adopt ? null : "failed",
            },
          })
        : { count: 0 };

    if (reowed.count > 0) {
      await tx.goalSource.updateMany({
        data: { answeredAt: null },
        where: { answeredAt: { not: null }, goal: { userId }, sourceId },
      });

      await oweFollowUps({
        db: tx,
        followUps: [{ input: { sourceId }, kind: "readUpload" }],
        userId,
      });
    }

    if (!usage && uploads.count + uploaded.count + given + attached === 0) {
      return unchanged({ adopted: false, released: false });
    }

    const released = reowed.count === 0 && (Boolean(previous) || uploaded.count + given === 0);

    if (usage) {
      if (released) {
        await releaseUploadInWrite({ recordId: usage.recordId, transaction: tx, userId });
      } else {
        await tx.usageRecord.update({
          data: { countedAt: new Date() },
          where: { id: usage.recordId, kind: "upload", releasedAt: null, userId },
        });
      }
    }

    return { adopted: reowed.count > 0, released };
  });

  if (usage && result.released) {
    revalidateCacheTags([getAllowanceCacheTag(userId)]);
  }

  return result.adopted;
}
