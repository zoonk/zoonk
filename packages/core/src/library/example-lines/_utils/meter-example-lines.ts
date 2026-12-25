import "server-only";
import { matching, tables } from "@zoonk/db";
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
type Writing = { status: "allowed"; claimedAt: Date; key: string; usageId?: string };
const CLAIM_MS = 360_000;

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

  const background = `example-lines:${targetId}`;
  const learner = `${background}:learner`;
  const rewrite = `${background}:rewrite`;

  const claim = await writeLearnerChange<Writing, Refusal>({ userId }, async (transaction) => {
    const { decision, recorded, recordId } = await claimUsageInWrite({
      kind: "assist",
      targetId,
      transaction,
      viewer,
    });

    if (decision.status !== "allowed") {
      return unchanged(decision);
    }

    // Let a learner overtake preparation. Only the last empty attempt can return their shared assist.
    const active =
      !recorded &&
      (await transaction.query.workClaims.findFirst({
        columns: { key: true },
        where: {
          createdAt: { gt: new Date(Date.now() - CLAIM_MS) },
          key: { in: [background, learner, rewrite] },
        },
      }));

    if (active && !interactive) {
      return unchanged({ retryAfterSeconds: 1, status: "slowDown" });
    }

    const owns = recorded || recordId === pickedUsageId || (active && active.key === background);
    const preparationKey = owns ? background : rewrite;
    const key = interactive ? learner : preparationKey;
    const claimedAt = await takeWorkClaim(transaction, { key, ttlMs: CLAIM_MS, userId });

    return claimedAt
      ? { claimedAt, key, status: "allowed", usageId: owns ? recordId : undefined }
      : unchanged({ retryAfterSeconds: 1, status: "slowDown" });
  });

  if (claim.status !== "allowed") {
    return claim;
  }

  const { claimedAt, key, usageId } = claim;
  revalidateCacheTags([getAllowanceCacheTag(userId)]);
  const { data, error } = await safeAsync(run);

  await writeLearnerChange({ userId }, async (tx) => {
    if (!(await releaseWorkClaim(tx, { claimedAt, key }))) {
      return unchanged(false);
    }

    if (error && usageId) {
      const other = await tx.query.workClaims.findFirst({
        where: { key: interactive ? background : learner },
      });

      if (other) {
        return true;
      }

      await tx
        .update(tables.usageRecords)
        .set({ releasedAt: new Date(), targetId: usageId })
        .where(
          matching.usageRecords({
            countedAt: { isNull: true },
            id: usageId,
            kind: "assist",
            targetId,
            userId,
          }),
        );
    } else if (!picking && !error) {
      await tx
        .update(tables.usageRecords)
        .set({ countedAt: new Date() })
        .where(
          matching.usageRecords({ countedAt: { isNull: true }, kind: "assist", targetId, userId }),
        );
    }

    return true;
  });

  if (error) {
    revalidateCacheTags([getAllowanceCacheTag(userId)]);
    throw error;
  }

  return { status: "ready", usageId, value: data };
}
