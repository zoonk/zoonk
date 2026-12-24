import "server-only";
import { prisma } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getGoalsCacheTag } from "../../cache/tags";
import { researchUploadAnswerSchema } from "../../follow-ups/follow-up-contract";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { type ResearchUploadAnswerKey } from "./goal-upload-request";
import { followSourceRedirects } from "./own-sources";
import { SOURCE_READING, getSourceReadStatus } from "./source-read-status";

export async function getOwedResearchUploadAnswer({ answerId, userId }: ResearchUploadAnswerKey) {
  const row = await prisma.orm.public.FollowUp.where({
    key: answerId,
    kind: "answerResearchUpload",
    userId,
  })
    .select("id", "input", "revision")
    .first();

  if (!row) {
    return null;
  }

  const input = researchUploadAnswerSchema.parse(row.input);
  return { ...input, id: row.id, revision: row.revision, userId };
}

type OwedResearchUploadAnswer = NonNullable<
  Awaited<ReturnType<typeof getOwedResearchUploadAnswer>>
>;

export async function getReadableResearchUploadIds({
  claimedSourceIds,
  sourceIds,
}: Pick<OwedResearchUploadAnswer, "claimedSourceIds" | "sourceIds">): Promise<string[]> {
  const [ids, claimedIds] = await Promise.all([
    followSourceRedirects(sourceIds),
    followSourceRedirects(claimedSourceIds),
  ]);

  const sources = await prisma.orm.public.Source.where((source) => source.id.in(ids))
    .select(...SOURCE_READING, "id")
    .all();

  const readable = new Set(
    sources.filter((source) => getSourceReadStatus(source) === "readable").map(({ id }) => id),
  );

  return claimedIds.some((id) => readable.has(id)) ? ids.filter((id) => readable.has(id)) : [];
}

export async function reopenResearchUploadAnswer({
  goalId,
  id,
  reason,
  revision,
  userId,
}: OwedResearchUploadAnswer): Promise<void> {
  const reopened = await writeLearnerChange({ userId }, async (tx) => {
    const ended = await tx.orm.public.FollowUp.where({ id, revision }).deleteAndCount();

    if (ended === 0) {
      return unchanged(false);
    }

    const count = await tx.orm.public.Goal.where({
      id: goalId,
      researchUploadReason: null,
      userId,
    }).updateAndCount({ researchUploadReason: reason });

    return count > 0;
  });

  if (reopened) {
    revalidateCacheTags([getGoalsCacheTag(userId)]);
  }
}
