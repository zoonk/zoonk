import "server-only";
import { type TransactionClient, type UsageKind } from "@zoonk/db";
import { findHold } from "../../brands/billing/holds";
import { type EntitlementTier } from "../contract";
import { type AdmittedCover, admitCover, findOwnHold } from "./admit-cover";
import { admitSponsor, toRunHold, toUsageHold } from "./admit-sponsor";
import { type EntitlementViewer } from "./entitlement-viewer";

/** What a company set aside for a use of this person's that it took, while its work goes on. */
export async function findPaidHold(
  transaction: TransactionClient,
  use: { kind: UsageKind; organizationId: string; targetId: string; userId: string },
): Promise<string | null> {
  const shared =
    (await findHold({ db: transaction, ...toRunHold(use) })) ??
    (await findHold({ db: transaction, ...toUsageHold(use) }));

  // What's shared has one hold for all, which may be another company's.
  if (shared?.organizationId === use.organizationId) {
    return shared.id;
  }

  const own = await findOwnHold(transaction, use);
  return own?.id ?? null;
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
