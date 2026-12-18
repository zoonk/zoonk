import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { getLearningProfileCacheTag } from "../../cache/tags";
import { toUsageClaimTarget } from "../../entitlements/_utils/usage-claim-target";
import { claimUsageFor } from "../../entitlements/claim-usage";
import { type OwedFollowUp } from "../../follow-ups/follow-up-contract";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";

type ProfileTask = Extract<OwedFollowUp, { kind: "compileGoalLens" | "suggestProfileTools" }>;

const CLAIM_PREFIX = {
  compileGoalLens: "goal-lens",
  suggestProfileTools: "profile-tools",
} as const;

function currentAsk({ id, kind, revision, userId }: ProfileTask) {
  return { failedAt: null, id, kind, revision, userId };
}

export async function isAskCurrent(task: ProfileTask): Promise<boolean> {
  return (await prisma.followUp.findUnique({ where: currentAsk(task) })) !== null;
}

export async function claimAskUsage(task: ProfileTask): Promise<boolean> {
  const targetId = toUsageClaimTarget(`${CLAIM_PREFIX[task.kind]}:${task.id}:${task.revision}`);

  const claim = await claimUsageFor({
    kind: "assist",
    spendOnly: task.kind === "compileGoalLens",
    targetId,
    userId: task.userId,
  });

  return claim.status === "allowed";
}

/** Saves unless a newer ask replaced this one; a null `save` records the failure instead. */
export async function settleAsk(
  task: ProfileTask,
  save: ((tx: TransactionClient) => Promise<boolean>) | null,
): Promise<void> {
  const where = currentAsk(task);

  if (!save) {
    await prisma.followUp.updateMany({ data: { failedAt: new Date() }, where });
    return;
  }

  const changed = await writeLearnerChange({ userId: task.userId }, async (tx) => {
    const { count } = await tx.followUp.deleteMany({ where });
    return count === 0 ? unchanged(false) : save(tx);
  });

  if (changed) {
    revalidateCacheTags([getLearningProfileCacheTag(task.userId)]);
  }
}
