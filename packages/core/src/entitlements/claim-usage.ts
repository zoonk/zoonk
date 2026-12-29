import "server-only";
import { randomUUID } from "node:crypto";
import { type TransactionClient, type UsageKind } from "@zoonk/db";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getAllowanceCacheTag } from "../cache/tags";
import { claimUsageForViewer } from "./_utils/claim-usage-for-viewer";
import { claimUsageInTransaction } from "./_utils/claim-usage-in-transaction";
import {
  type EntitlementViewer,
  getEntitlementViewer,
  getEntitlementViewerFor,
} from "./_utils/entitlement-viewer";
import { type ClaimSubject } from "./_utils/find-sponsor";
import { lockUsageForViewer } from "./_utils/usage-lock";
import { type UsageDecision } from "./contract";

type UsageClaim = {
  /** What the work costs, when it's more than the kind's own estimate. */
  costMicros?: number;
  tutorRevision?: number;
  generated?: boolean;
  kind: UsageKind;
  /** The goal and lesson the use is for. A company that sponsors them pays for it. */
  subject?: ClaimSubject;
  targetId: string;
};

async function claimAs({
  costMicros,
  tutorRevision,
  generated = false,
  kind,
  subject,
  targetId,
  viewer,
  preparing = false,
}: UsageClaim & { preparing?: boolean; viewer: EntitlementViewer | null }): Promise<UsageDecision> {
  if (!viewer) {
    return { status: "unauthorized" };
  }

  const decision = await claimUsageForViewer({
    costMicros,
    generated,
    kind,
    now: new Date(),
    preparing,
    subject,
    targetId,
    tutorRevision,
    viewer,
  });

  if (decision.status === "allowed") {
    revalidateCacheTags([getAllowanceCacheTag(viewer.userId)]);
  }

  return decision;
}

/**
 * Claim immediately before work and obey the decision; targetId makes retries free, except an
 * outline's or a map's: each one that starts again spends again, without using another slot.
 */
export async function claimUsage(claim: UsageClaim): Promise<UsageDecision> {
  return claimAs({ ...claim, viewer: await getEntitlementViewer() });
}

/** Internal, for workflows: `userId` must come from the learner's own write. */
export async function claimUsageFor({
  userId,
  ...claim
}: UsageClaim & { userId: string }): Promise<UsageDecision> {
  return claimAs({
    ...claim,
    preparing: claim.kind === "lessonStart" && claim.generated === true,
    viewer: await getEntitlementViewerFor(userId),
  });
}

/** Claim immediately before starting a small AI call. One tried again under its `targetId` is free. */
export function claimAssist(targetId: string = randomUUID()): Promise<UsageDecision> {
  return claimUsage({ kind: "assist", targetId });
}

/**
 * Claims inside the caller's learner write, after the write's own checks, so it's charged only if
 * that write commits. `recorded` says the claim wrote a row the write must keep. The caller expires
 * the allowance tag once it commits.
 */
export async function claimUsageInWrite({
  tutorRevision,
  costMicros,
  kind,
  runCostMicros,
  subject,
  targetId,
  transaction,
  viewer,
}: {
  tutorRevision?: number;
  costMicros?: number;
  kind: UsageKind;
  runCostMicros?: number;
  subject?: ClaimSubject;
  targetId: string;
  transaction: TransactionClient;
  viewer: EntitlementViewer;
}) {
  await lockUsageForViewer({ transaction, userId: viewer.userId });

  return claimUsageInTransaction({
    costMicros,
    generated: false,
    kind,
    now: new Date(),
    runCostMicros,
    subject,
    targetId,
    transaction,
    tutorRevision,
    viewer,
  });
}

/** Claims a small AI call inside the caller's learner write, as `claimUsageInWrite` does. */
export async function claimAssistInWrite({
  costMicros,
  runCostMicros,
  subject,
  transaction,
  viewer,
}: {
  costMicros?: number;
  runCostMicros?: number;
  subject?: ClaimSubject;
  transaction: TransactionClient;
  viewer: EntitlementViewer;
}): Promise<UsageDecision> {
  const { decision } = await claimUsageInWrite({
    costMicros,
    kind: "assist",
    runCostMicros,
    subject,
    targetId: randomUUID(),
    transaction,
    viewer,
  });

  return decision;
}
