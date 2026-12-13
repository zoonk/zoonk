import "server-only";
import { safeAsync } from "@zoonk/utils/error";
import { revalidateCacheTags } from "../../../cache/revalidate-cache-tags";
import { getAllowanceCacheTag } from "../../../cache/tags";
import {
  getEntitlementViewer,
  getEntitlementViewerFor,
} from "../../../entitlements/_utils/entitlement-viewer";
import { claimUsageInWrite } from "../../../entitlements/claim-usage";
import { type UsageDecision } from "../../../entitlements/contract";
import { releaseWorkClaim, takeWorkClaim } from "../../../learner/_utils/work-claim";
import { unchanged, writeLearnerChange } from "../../../learner/_utils/write-learner-change";

type Refusal = Exclude<UsageDecision, { status: "allowed" }>;
type Writing = { status: "allowed"; claimedAt: Date; usageId?: string };

/** A fact pick can hand its claim on to the first lesson. Rewriting a paid line never returns it. */
export async function meterExampleLines<T>({
  interactive = false,
  picking = false,
  run,
  targetId,
  userId,
  pickedUsageId,
}: {
  interactive?: boolean;
  picking?: boolean;
  run: () => Promise<T>;
  targetId: string;
  userId: string;
  pickedUsageId?: string;
}): Promise<Refusal | { status: "ready"; value: T; usageId?: string }> {
  const viewer = await (interactive ? getEntitlementViewer() : getEntitlementViewerFor(userId));

  if (viewer?.userId !== userId) {
    return { status: "unauthorized" };
  }

  const key = `example-lines:${targetId}`;

  const claim = await writeLearnerChange<Writing, Refusal>({ userId }, async (transaction) => {
    const claimedAt = await takeWorkClaim(transaction, { key, ttlMs: 360_000, userId });

    if (!claimedAt) {
      return unchanged({ retryAfterSeconds: 1, status: "slowDown" });
    }

    const { decision, recorded, recordId } = await claimUsageInWrite({
      kind: "assist",
      targetId,
      transaction,
      viewer,
    });

    if (decision.status !== "allowed") {
      return unchanged(decision);
    }

    return {
      claimedAt,
      status: "allowed",
      usageId: recorded || recordId === pickedUsageId ? recordId : undefined,
    };
  });

  if (claim.status !== "allowed") {
    return claim;
  }

  const { claimedAt, usageId } = claim;
  revalidateCacheTags([getAllowanceCacheTag(userId)]);
  const { data, error } = await safeAsync(run);

  await writeLearnerChange({ userId }, async (tx) => {
    if (!(await releaseWorkClaim(tx, { claimedAt, key }))) {
      return unchanged(false);
    }

    if (error && usageId) {
      await tx.usageRecord.updateMany({
        data: { releasedAt: new Date(), targetId: usageId },
        where: { countedAt: null, id: usageId, kind: "assist", targetId, userId },
      });
    } else if (!picking && !error) {
      await tx.usageRecord.updateMany({
        data: { countedAt: new Date() },
        where: { countedAt: null, kind: "assist", targetId, userId },
      });
    }

    return true;
  });

  if (error) {
    revalidateCacheTags([getAllowanceCacheTag(userId)]);
    throw error;
  }

  return { status: "ready", usageId, value: data };
}
