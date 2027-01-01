import "server-only";
import { randomUUID } from "node:crypto";
import { type Goal, type TransactionClient, tables } from "@zoonk/db";
import { getHashedUuid } from "@zoonk/utils/hashed-uuid";
import { getEntitlementViewerFor } from "../../entitlements/_utils/entitlement-viewer";
import { claimGuestSpend } from "../../entitlements/_utils/guest-spend-budget";
import { lockUsageForViewer } from "../../entitlements/_utils/usage-lock";
import { claimUsageInWrite } from "../../entitlements/claim-usage";
import { type UsageDecision } from "../../entitlements/contract";
import { NEW_ATTEMPT_COST_MICROS } from "../../entitlements/limits";

const costMicros = NEW_ATTEMPT_COST_MICROS.research;

function getFirstAnswerTarget(goalId: string): string {
  return getHashedUuid(`examResearch:firstAnswer:${goalId}`);
}

function getCorrectionTarget(goalId: string): string {
  return getHashedUuid(`examResearch:correction:${goalId}`);
}

/**
 * The goal's own admission paid for the research its first answer starts, so that one is never
 * refused. One correction leaves the learner's allowance alone too, and a guest's comes out of the
 * day all guests share. Every later change pays for its research. What was used is counted in usage
 * rows, since a goal's `details` can be sent by a client.
 */
export async function claimExamResearch({
  goal: { id: goalId, organizationId, userId },
  tx,
}: {
  goal: Pick<Goal, "id" | "organizationId" | "userId">;
  tx: TransactionClient;
}): Promise<UsageDecision> {
  const viewer = await getEntitlementViewerFor(userId, tx);

  if (!viewer) {
    return { status: "unauthorized" };
  }

  await lockUsageForViewer({ transaction: tx, userId });

  const firstAnswer = getFirstAnswerTarget(goalId);
  const correction = getCorrectionTarget(goalId);

  const used = await tx.query.usageRecords.findMany({
    columns: { targetId: true },
    where: { kind: "assist", targetId: { in: [firstAnswer, correction] }, userId },
  });

  const covered = [firstAnswer, correction].find(
    (target) => !used.some(({ targetId }) => targetId === target),
  );

  if (!covered) {
    const { decision } = await claimUsageInWrite({
      costMicros,
      kind: "assist",
      subject: { goalId },
      targetId: randomUUID(),
      transaction: tx,
      viewer,
    });

    return decision;
  }

  const now = new Date();
  const guestSpendMicros = viewer.isGuest && covered === correction ? costMicros : 0;

  if (
    guestSpendMicros > 0 &&
    !(await claimGuestSpend({ costMicros: guestSpendMicros, now, organizationId, transaction: tx }))
  ) {
    return { status: "signUpRequired" };
  }

  await tx
    .insert(tables.usageRecords)
    .values({
      createdAt: now,
      guestSpendMicros,
      kind: "assist",
      releasedAt: now,
      targetId: covered,
      userId,
    });

  return { status: "allowed" };
}
