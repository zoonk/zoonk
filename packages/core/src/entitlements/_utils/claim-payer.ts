import "server-only";
import { type TransactionClient, type UsageKind, type UsageRecord } from "@zoonk/db";
import { findHold } from "../../brands/billing/holds";
import { type EntitlementTier } from "../contract";
import { getEstimatedCostMicros } from "../limits";
import { type AdmittedCover, admitCover, findOwnHold, holdOwnAgain } from "./admit-cover";
import { admitSponsor, toUsageHold } from "./admit-sponsor";
import { type EntitlementViewer } from "./entitlement-viewer";
import { type ClaimSubject } from "./find-sponsor";

/** Drawn or named again under the same claim, which its company pays for again. */
const RUNS_AGAIN = new Set<UsageKind>(["mindMap", "outline"]);

/** The hold an earlier claim's work carries, whoever's bill it's on. */
export async function findClaimHold({
  existing: { sponsorOrganizationId, targetId, userId },
  kind,
  now,
  subject,
  transaction,
  viewer: { payerId },
}: {
  existing: UsageRecord;
  kind: UsageKind;
  now: Date;
  subject?: ClaimSubject;
  transaction: TransactionClient;
  viewer: EntitlementViewer;
}): Promise<string | null> {
  if (!sponsorOrganizationId) {
    return null;
  }

  const hold =
    (await findOwnHold(transaction, { kind, targetId, userId })) ??
    (await findHold({ db: transaction, ...toUsageHold({ kind, targetId }) }));

  if (hold || payerId !== sponsorOrganizationId || !RUNS_AGAIN.has(kind)) {
    return hold?.id ?? null;
  }

  const again = await holdOwnAgain(transaction, {
    costMicros: getEstimatedCostMicros({ generated: true, kind }),
    goalId: subject?.goalId,
    kind,
    lessonId: subject?.lessonId,
    now,
    organizationId: payerId,
    started: true,
    targetId,
    userId,
  });

  return again.status === "held" ? again.holdId : null;
}

/**
 * Whose bill a claim goes on, besides the person's own plan: a company they learn with, for its own courses, then
 * the one they work for, for anything they pick alone.
 */
export async function findClaimPayer({
  continuing,
  costMicros,
  required,
  ...claim
}: Parameters<typeof admitSponsor>[0] & {
  continuing?: boolean;
  costMicros: number;
  required?: number;
}): Promise<AdmittedCover | null> {
  const sponsor = await admitSponsor(claim);

  return sponsor
    ? { sponsor, status: "admitted" }
    : admitCover({ ...claim, continuing, costMicros, required });
}

/** What a claim nobody else pays for is decided on: a company's cover is no Plus without the company. */
export function toOwnTier({ payerId, tier }: EntitlementViewer): EntitlementTier {
  return payerId ? "free" : tier;
}
