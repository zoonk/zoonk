import "server-only";
import {
  createPasskeyApprovalOptions,
  verifyPasskeyApproval,
} from "@zoonk/auth/passkeys/passkey-approval";
import {
  type PasskeyApprovalOptions,
  type PasskeyAssertion,
} from "@zoonk/auth/passkeys/passkey-approval-contract";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { getStaffSessionUser } from "../staff/_utils/staff-session";
import { applyApprovedBatch } from "./_utils/apply-approved-batch";
import { logContentFix } from "./_utils/content-fix-view";
import { type Decided, type Refused, decideAs } from "./_utils/decision";
import { STAFF_SCOPE, ofScope } from "./_utils/fix-scope";
import { MAX_BATCH_FIXES } from "./batches";

export type ContentFixDecision =
  | Refused
  | Decided
  | { status: "approvalExpired" | "assertionInvalid" };

/**
 * Whether the signed-in staff person can approve fixes yet (approving needs a passkey), and who
 * they are, so a page offers to finish only the fixes they approved.
 */
export async function getStaffPasskeyStatus(): Promise<
  Refused | { hasPasskey: boolean; status: "ready"; userId: string }
> {
  const decider = await getStaffSessionUser();

  if (decider.status !== "ready") {
    return decider;
  }

  const passkeys = await prisma.passkey.count({ where: { userId: decider.userId } });
  return { hasPasskey: passkeys > 0, status: "ready", userId: decider.userId };
}

function isSelection(fixIds: readonly string[]): boolean {
  return fixIds.length > 0 && fixIds.length <= MAX_BATCH_FIXES && fixIds.every((id) => isUuid(id));
}

/**
 * Starts approving the selected fixes of a batch: one single-use challenge, stored on exactly
 * those fixes, that one of the approver's own passkeys signs with user verification. Asking again
 * replaces it. `changed` means the selection no longer matches the batch's proposed fixes ready to
 * approve (a fix still waiting for its media isn't), so the approver reads the page again before
 * signing.
 */
export async function getContentFixApprovalOptions({
  batchId,
  fixIds,
}: {
  batchId: string;
  fixIds: readonly string[];
}): Promise<
  | Refused
  | { status: "changed" | "needsPasskey" }
  | { options: PasskeyApprovalOptions; status: "ready" }
> {
  const decider = await getStaffSessionUser();

  if (decider.status !== "ready") {
    return decider;
  }

  const selected = [...new Set(fixIds)];

  if (!isUuid(batchId) || !isSelection(selected)) {
    return { status: "notFound" };
  }

  const options = await createPasskeyApprovalOptions(decider.userId);

  if (!options) {
    return { status: "needsPasskey" };
  }

  const challenged = await prisma.$transaction(async (tx) => {
    const cleared = { approvalChallenge: null, approvalExpiresAt: null };
    const proposed = { ...ofScope(STAFF_SCOPE), batchId, status: "proposed" as const };

    await tx.contentFix.updateMany({ data: cleared, where: proposed });

    const { count } = await tx.contentFix.updateMany({
      data: {
        approvalChallenge: options.challenge,
        approvalExpiresAt: new Date(Date.now() + options.timeout),
      },
      where: { ...proposed, id: { in: selected }, mediaOwedAt: null },
    });

    if (count !== selected.length) {
      await tx.contentFix.updateMany({ data: cleared, where: proposed });
    }

    return count === selected.length;
  });

  return challenged ? { options, status: "ready" } : { status: "changed" };
}

async function approve({
  assertion,
  batchId,
  deciderId,
}: {
  assertion: PasskeyAssertion;
  batchId: string;
  deciderId: string;
}): Promise<ContentFixDecision> {
  const [pending] = await prisma.contentFix.findMany({
    select: { approvalChallenge: true, approvalExpiresAt: true },
    take: 1,
    where: {
      ...ofScope(STAFF_SCOPE),
      approvalChallenge: { not: null },
      batchId,
      status: "proposed",
    },
  });

  if (!pending?.approvalChallenge) {
    return applyApprovedBatch({ batchId, deciderId, scope: STAFF_SCOPE });
  }

  const now = new Date();

  if (!pending.approvalExpiresAt || pending.approvalExpiresAt <= now) {
    return { status: "approvalExpired" };
  }

  const verified = await verifyPasskeyApproval({
    assertion,
    expectedChallenge: pending.approvalChallenge,
    userId: deciderId,
  });

  if (!verified) {
    return { status: "assertionInvalid" };
  }

  await prisma.contentFix.updateMany({
    data: { approvalChallenge: null, approvalExpiresAt: null, deciderId, status: "approved" },
    where: {
      ...ofScope(STAFF_SCOPE),
      approvalChallenge: pending.approvalChallenge,
      approvalExpiresAt: { gt: now },
      batchId,
      mediaOwedAt: null,
      status: "proposed",
    },
  });

  return applyApprovedBatch({ batchId, deciderId, scope: STAFF_SCOPE });
}

function outcomeOf(result: ContentFixDecision): string {
  if (result.status !== "decided") {
    return result.status;
  }

  return [...new Set(result.fixes.map((fix) => fix.status))].toSorted().join(",");
}

async function decide({
  action,
  batchId,
  run,
}: {
  action: "approve" | "resume";
  batchId: string;
  run: (deciderId: string) => Promise<ContentFixDecision>;
}): Promise<ContentFixDecision> {
  const started = performance.now();
  const decider = await getStaffSessionUser();

  const result = await decideAs({ decider, id: batchId, run });

  logContentFix({
    action,
    actorUserId: decider.status === "ready" ? decider.userId : null,
    batchId: isUuid(batchId) ? batchId : null,
    outcome: outcomeOf(result),
    started,
  });

  return result;
}

/**
 * Approves the batch's fixes that hold the challenge `assertion` signed, when it's the signed-in
 * staff person's own passkey on Admin's page, then applies each: it applies only while every row
 * still holds the `before` it recorded, and otherwise ends stale. A repeat returns what was
 * decided.
 */
export function approveContentFixes({
  assertion,
  batchId,
}: {
  assertion: PasskeyAssertion;
  batchId: string;
}): Promise<ContentFixDecision> {
  return decide({
    action: "approve",
    batchId,
    run: (deciderId) => approve({ assertion, batchId, deciderId }),
  });
}

/**
 * Applies what the same staff person already approved with a passkey but didn't finish applying,
 * such as after a crash. No other fix can join, so it needs no new passkey.
 */
export function resumeContentFixes(batchId: string): Promise<ContentFixDecision> {
  return decide({
    action: "resume",
    batchId,
    run: (deciderId) => applyApprovedBatch({ batchId, deciderId, scope: STAFF_SCOPE }),
  });
}
